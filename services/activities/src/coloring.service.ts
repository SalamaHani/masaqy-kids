import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccessTokenClaims,
  AdminColoringTemplate,
  ColoringCategoryView,
  ColoringTemplateView,
  TemplateArt,
} from '@masaqy/contracts';
import { TEMPLATE_SVG_MAX_BYTES } from '@masaqy/contracts';
import { z } from 'zod';
import type { ColoringCategory, ColoringTemplate } from '../generated/prisma';
import { childOf, parse } from './center.service';
import { AuditService, PrismaService, type RequestContext } from './common';
import { PEERS, type Peers } from './peers';
import { importSvg, SvgImportError } from './svg';

const text = (max: number) => z.string().trim().min(1).max(max);
const age = z.coerce.number().int().min(3).max(16);
const bool = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((v) => v === true || v === 'true');

const templateFields = z
  .object({
    categoryId: z.string().uuid(),
    titleAr: text(80),
    titleEn: text(80),
    ageMin: age,
    ageMax: age,
    isFree: bool.default(true),
    published: bool.default(false),
    sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict()
  .refine((v) => v.ageMin <= v.ageMax, {
    message: 'ageMin must not exceed ageMax',
    path: ['ageMin'],
  });

const templatePatch = z
  .object({
    categoryId: z.string().uuid(),
    titleAr: text(80),
    titleEn: text(80),
    ageMin: age,
    ageMax: age,
    isFree: z.boolean(),
    published: z.boolean(),
    sortOrder: z.number().int().min(0).max(10_000),
  })
  .partial()
  .strict();

const categorySchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
    nameAr: text(60),
    nameEn: text(60),
    icon: z
      .string()
      .regex(/^[A-Za-z0-9]{2,30}$/)
      .default('Palette'),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
  })
  .strict();

function templateView(t: ColoringTemplate, locked: boolean): ColoringTemplateView {
  return {
    id: t.id,
    categoryId: t.categoryId,
    title: { ar: t.titleAr, en: t.titleEn },
    ageMin: t.ageMin,
    ageMax: t.ageMax,
    isFree: t.isFree,
    locked,
    art: t.art as unknown as TemplateArt,
  };
}

function adminView(t: ColoringTemplate): AdminColoringTemplate {
  return {
    ...templateView(t, false),
    published: t.published,
    sortOrder: t.sortOrder,
    createdAt: t.createdAt.toISOString(),
  };
}

function categoryView(c: ColoringCategory, count: number): ColoringCategoryView {
  return { id: c.id, slug: c.slug, name: { ar: c.nameAr, en: c.nameEn }, icon: c.icon, count };
}

@Injectable()
export class ColoringService {
  private readonly logger = new Logger(ColoringService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(PEERS) private readonly peers: Peers,
  ) {}

  /** Members-only drawings need a place in a group; if the course service is down, they stay locked. */
  private async member(childId: string): Promise<boolean> {
    return this.peers.isMember(childId).catch((err: unknown) => {
      this.logger.warn({ err }, 'membership unknown: members-only drawings stay locked');
      return false;
    });
  }

  // ---------- the child ----------

  async categories(): Promise<ColoringCategoryView[]> {
    const [cats, counts] = await Promise.all([
      this.prisma.coloringCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }] }),
      this.prisma.coloringTemplate.groupBy({
        by: ['categoryId'],
        where: { published: true },
        _count: { _all: true },
      }),
    ]);
    return cats
      .map((c) => categoryView(c, counts.find((n) => n.categoryId === c.id)?._count._all ?? 0))
      .filter((c) => c.count > 0);
  }

  async templates(me: AccessTokenClaims, slug: string) {
    const { childId } = childOf(me);
    const category = await this.prisma.coloringCategory.findUnique({ where: { slug } });
    if (!category) throw new NotFoundException('Category not found.');
    const [rows, member] = await Promise.all([
      this.prisma.coloringTemplate.findMany({
        where: { categoryId: category.id, published: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.member(childId),
    ]);
    return {
      category: categoryView(category, rows.length),
      templates: rows.map((t) => templateView(t, !t.isFree && !member)),
    };
  }

  async template(me: AccessTokenClaims, id: string): Promise<ColoringTemplateView> {
    const { childId } = childOf(me);
    const t = await this.prisma.coloringTemplate.findFirst({ where: { id, published: true } });
    if (!t) throw new NotFoundException('Drawing not found.');
    if (!t.isFree && !(await this.member(childId)))
      throw new ForbiddenException({
        message: 'This drawing is for members.',
        code: 'MEMBERS_ONLY',
      });
    return templateView(t, false);
  }

  // ---------- staff ----------

  async adminCategories(): Promise<ColoringCategoryView[]> {
    const [cats, counts] = await Promise.all([
      this.prisma.coloringCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { slug: 'asc' }] }),
      this.prisma.coloringTemplate.groupBy({ by: ['categoryId'], _count: { _all: true } }),
    ]);
    return cats.map((c) =>
      categoryView(c, counts.find((n) => n.categoryId === c.id)?._count._all ?? 0),
    );
  }

  async createCategory(me: AccessTokenClaims, body: unknown, ctx: RequestContext) {
    const data = parse(categorySchema, body);
    if (await this.prisma.coloringCategory.findUnique({ where: { slug: data.slug } }))
      throw new ConflictException('A category with this slug exists.');
    const c = await this.prisma.coloringCategory.create({ data });
    await this.audit.record(
      {
        action: 'coloring.category_created',
        actorId: me.sub,
        targetType: 'coloring_category',
        targetId: c.id,
      },
      ctx,
    );
    return categoryView(c, 0);
  }

  async adminTemplates(q: { categoryId?: unknown }): Promise<AdminColoringTemplate[]> {
    const categoryId =
      typeof q.categoryId === 'string' && /^[0-9a-f-]{36}$/.test(q.categoryId)
        ? q.categoryId
        : undefined;
    const rows = await this.prisma.coloringTemplate.findMany({
      where: categoryId ? { categoryId } : {},
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });
    return rows.map(adminView);
  }

  /** A new drawing from an uploaded SVG; hidden until published. */
  async createTemplate(
    me: AccessTokenClaims,
    file: Express.Multer.File | undefined,
    body: unknown,
    ctx: RequestContext,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose an SVG file.');
    if (file.size > TEMPLATE_SVG_MAX_BYTES) throw new BadRequestException('The SVG is too large.');
    const fields = parse(templateFields, body);
    if (!(await this.prisma.coloringCategory.findUnique({ where: { id: fields.categoryId } })))
      throw new BadRequestException('categoryId: unknown category');
    let imported;
    try {
      imported = importSvg(file.buffer.toString('utf8'));
    } catch (err) {
      if (err instanceof SvgImportError)
        throw new BadRequestException({ message: err.message, code: 'BAD_SVG' });
      throw err;
    }
    const t = await this.prisma.coloringTemplate.create({
      data: { ...fields, art: imported.art as object, createdBy: me.sub },
    });
    await this.audit.record(
      {
        action: 'coloring.template_created',
        actorId: me.sub,
        targetType: 'coloring_template',
        targetId: t.id,
        metadata: { regions: imported.art.regions.length, skipped: imported.skipped },
      },
      ctx,
    );
    return { template: adminView(t), skipped: imported.skipped };
  }

  async updateTemplate(me: AccessTokenClaims, id: string, body: unknown, ctx: RequestContext) {
    const patch = parse(templatePatch, body);
    const t = await this.prisma.coloringTemplate.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Drawing not found.');
    const ageMin = patch.ageMin ?? t.ageMin;
    const ageMax = patch.ageMax ?? t.ageMax;
    if (ageMin > ageMax) throw new BadRequestException('ageMin: must not exceed ageMax');
    if (
      patch.categoryId &&
      !(await this.prisma.coloringCategory.findUnique({ where: { id: patch.categoryId } }))
    )
      throw new BadRequestException('categoryId: unknown category');
    const updated = await this.prisma.coloringTemplate.update({ where: { id }, data: patch });
    await this.audit.record(
      {
        action: 'coloring.template_updated',
        actorId: me.sub,
        targetType: 'coloring_template',
        targetId: id,
        metadata: { fields: Object.keys(patch) },
      },
      ctx,
    );
    return adminView(updated);
  }

  /** Children's saved works made from it stay (they keep their own image and state). */
  async deleteTemplate(me: AccessTokenClaims, id: string, ctx: RequestContext) {
    const res = await this.prisma.coloringTemplate.deleteMany({ where: { id } });
    if (!res.count) throw new NotFoundException('Drawing not found.');
    await this.audit.record(
      {
        action: 'coloring.template_deleted',
        actorId: me.sub,
        targetType: 'coloring_template',
        targetId: id,
      },
      ctx,
    );
  }
}
