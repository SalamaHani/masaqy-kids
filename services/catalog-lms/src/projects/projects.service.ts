import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  PROJECT_CATEGORIES,
  PROJECT_IMAGE_MAX_BYTES,
  PROJECT_MAX_IMAGES,
  PROJECT_MAX_PENDING,
  type AccessTokenClaims,
  type ChildLookup,
  type ProjectHiddenReason,
  type ProjectView,
  type PublicProject,
} from '@masaqy/contracts';
import { outboxEvent } from '@masaqy/nest-common';
import { z } from 'zod';
import type { Project, ProjectImage } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { IDENTITY_CLIENT, type IdentityClient } from '../identity-client';
import { sniffLessonFile, type LessonStorage } from '../lessons/lesson-storage';
import { stripImageMetadata } from '../media/strip-metadata';

export const PROJECT_STORAGE = Symbol('PROJECT_STORAGE');
const MAX_LOOSE_IMAGES = 20;
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as const;

const createSchema = z
  .object({
    category: z.enum(PROJECT_CATEGORIES),
    title: z.string().trim().min(2).max(120),
    description: z.string().trim().max(2000).default(''),
    showName: z.boolean().default(false),
    imageIds: z.array(z.string().uuid()).min(1).max(PROJECT_MAX_IMAGES),
  })
  .strict()
  .refine((v) => new Set(v.imageIds).size === v.imageIds.length, 'an image is listed twice');

const reviewSchema = z.discriminatedUnion('decision', [
  z
    .object({
      decision: z.literal('APPROVE'),
      showsChild: z.boolean(),
      note: z.string().trim().max(500).default(''),
    })
    .strict(),
  z.object({ decision: z.literal('REJECT'), note: z.string().trim().min(3).max(500) }).strict(),
]);

type WithImages = Project & { images: ProjectImage[] };

/** The one rule for the public: approved, and the parent's consents allow it right now. */
export function visibility(
  p: Project,
  child: ChildLookup | undefined,
): { visible: boolean; reason: ProjectHiddenReason | null; nameShown: boolean } {
  const nameShown = !!child && p.showName && child.consents.PUBLISH_NAME;
  const hidden = (reason: ProjectHiddenReason) => ({ visible: false, reason, nameShown });
  if (p.status !== 'APPROVED') return hidden('NOT_APPROVED');
  if (!child) return hidden('CONSENT_UNKNOWN');
  if (!child.consents.PUBLISH_WORK) return hidden('NO_WORK_CONSENT');
  if (p.showsChild && !child.consents.PUBLISH_IMAGE) return hidden('NO_IMAGE_CONSENT');
  return { visible: true, reason: null, nameShown };
}

const imageInfo = (i: ProjectImage) => ({ id: i.id, mime: i.mime, size: i.size });

function view(p: WithImages, child: ChildLookup | undefined): ProjectView {
  const v = visibility(p, child);
  return {
    id: p.id,
    childId: p.childId,
    childName: p.childName,
    category: p.category,
    title: p.title,
    description: p.description,
    showName: p.showName,
    showsChild: p.showsChild,
    status: p.status,
    reviewNote: p.reviewNote,
    createdAt: p.createdAt.toISOString(),
    publishedAt: p.publishedAt?.toISOString() ?? null,
    images: p.images.map(imageInfo),
    publiclyVisible: v.visible,
    hiddenReason: v.reason,
    nameShown: v.nameShown,
  };
}

const withImages = { images: { orderBy: { position: 'asc' as const } } };

/**
 * The projects gallery (ADR 0015). A child submits a project with photos; staff review it; the
 * public sees it only while approved AND the parent's consents (read live from identity) allow it.
 * Withdrawing a consent hides the project at once; a parent can also withdraw it for good.
 */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(IDENTITY_CLIENT) private readonly identity: IdentityClient,
    @Inject(PROJECT_STORAGE) private readonly storage: LessonStorage,
  ) {}

  /** For owners and staff: if identity is down, show the projects but treat consent as unknown. */
  private async lookupSoft(childIds: string[]) {
    try {
      return await this.identity.lookup(childIds);
    } catch {
      return new Map<string, ChildLookup>();
    }
  }

  private async views(rows: WithImages[]) {
    const children = await this.lookupSoft(rows.map((p) => p.childId));
    return rows.map((p) => view(p, children.get(p.childId)));
  }

  // ---------- the child ----------

  async upload(childId: string, file: { buffer: Buffer; size: number } | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a photo.');
    if (file.size > PROJECT_IMAGE_MAX_BYTES)
      throw new PayloadTooLargeException('The photo is larger than 5 MB.');
    const mime = sniffLessonFile(file.buffer);
    if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp')
      throw new BadRequestException('Only PNG, JPEG or WebP photos are accepted.');
    const clean = stripImageMetadata(file.buffer, mime);
    if (!clean) throw new BadRequestException('This photo could not be read.');
    const loose = await this.prisma.projectImage.count({ where: { childId, projectId: null } });
    if (loose >= MAX_LOOSE_IMAGES)
      throw new ConflictException('Too many photos waiting. Finish or remove a project first.');
    const key = `projects/${childId}/${randomUUID()}.${EXT[mime]}`;
    await this.storage.put(key, clean, mime);
    const img = await this.prisma.projectImage.create({
      data: { childId, key, mime, size: clean.length },
    });
    return imageInfo(img);
  }

  async create(child: AccessTokenClaims, body: unknown, ctx: RequestContext) {
    const r = createSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    if (!child.pid) throw new BadRequestException('Unknown parent.');
    const pending = await this.prisma.project.count({
      where: { childId: child.sub, status: 'SUBMITTED' },
    });
    if (pending >= PROJECT_MAX_PENDING)
      throw new ConflictException('Wait for your other projects to be reviewed first.');
    const images = await this.prisma.projectImage.findMany({
      where: { id: { in: r.data.imageIds }, childId: child.sub, projectId: null },
      select: { id: true },
    });
    if (images.length !== r.data.imageIds.length)
      throw new BadRequestException('A photo is not yours or is already used.');
    // the display name comes from identity, never from the request
    const me = (await this.identity.lookup([child.sub])).get(child.sub);
    if (!me) throw new NotFoundException('Child not found.');

    const project = await this.prisma.$transaction(async (tx) => {
      const p = await tx.project.create({
        data: {
          childId: child.sub,
          parentId: child.pid!,
          childName: me.displayName.slice(0, 40),
          category: r.data.category,
          title: r.data.title,
          description: r.data.description,
          showName: r.data.showName,
        },
      });
      for (const [position, id] of r.data.imageIds.entries()) {
        const res = await tx.projectImage.updateMany({
          where: { id, childId: child.sub, projectId: null },
          data: { projectId: p.id, position },
        });
        if (res.count !== 1) throw new ConflictException('A photo was used twice.');
      }
      return tx.project.findUniqueOrThrow({ where: { id: p.id }, include: withImages });
    });
    await this.audit.record(
      {
        action: 'project.submitted',
        actorId: child.sub,
        targetType: 'project',
        targetId: project.id,
        metadata: { category: project.category },
      },
      ctx,
    );
    return view(project, me);
  }

  async forChild(childId: string) {
    return this.views(
      await this.prisma.project.findMany({
        where: { childId, status: { not: 'WITHDRAWN' } },
        include: withImages,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  // ---------- the parent ----------

  async forParent(parentId: string) {
    return this.views(
      await this.prisma.project.findMany({
        where: { parentId, status: { not: 'WITHDRAWN' } },
        include: withImages,
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }

  /** The parent removes a project for good: it leaves the gallery and its photos are deleted. */
  async withdraw(parentId: string, id: string, ctx: RequestContext) {
    const p = await this.prisma.project.findFirst({
      where: { id, parentId, status: { not: 'WITHDRAWN' } },
      include: { images: true },
    });
    if (!p) throw new NotFoundException('Project not found.');
    await this.prisma.$transaction([
      this.prisma.projectImage.deleteMany({ where: { projectId: id } }),
      this.prisma.project.update({
        where: { id },
        data: { status: 'WITHDRAWN', publishedAt: null },
      }),
    ]);
    await Promise.all(p.images.map((i) => this.storage.remove(i.key).catch(() => undefined)));
    await this.audit.record(
      { action: 'project.withdrawn', actorId: parentId, targetType: 'project', targetId: id },
      ctx,
    );
    return { ok: true };
  }

  // ---------- staff review ----------

  async adminList(q: { status?: unknown }) {
    const status =
      q.status === 'APPROVED' || q.status === 'REJECTED' || q.status === 'SUBMITTED'
        ? q.status
        : 'SUBMITTED';
    return this.views(
      await this.prisma.project.findMany({
        where: { status },
        include: withImages,
        orderBy: { createdAt: status === 'SUBMITTED' ? 'asc' : 'desc' },
        take: 100,
      }),
    );
  }

  async adminGet(id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, include: withImages });
    if (!p) throw new NotFoundException('Project not found.');
    const children = await this.lookupSoft([p.childId]);
    const c = children.get(p.childId);
    return { ...view(p, c), consents: c?.consents ?? null };
  }

  /** The parent hears about a decision once: when it changes (not on a repeated save). */
  private reviewEvent(
    p: {
      id: string;
      parentId: string;
      childId: string;
      childName: string;
      title: string;
      status: string;
    },
    approved: boolean,
  ) {
    if (p.status === (approved ? 'APPROVED' : 'REJECTED')) return [];
    return [
      this.prisma.outboxEvent.create({
        data: outboxEvent('lms.project.reviewed', {
          projectId: p.id,
          childId: p.childId,
          parentId: p.parentId,
          childName: p.childName,
          title: p.title,
          approved,
        }),
      }),
    ];
  }

  async review(me: AccessTokenClaims, id: string, body: unknown, ctx: RequestContext) {
    const r = reviewSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const p = await this.prisma.project.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Project not found.');
    if (p.status === 'WITHDRAWN') throw new ConflictException('The parent withdrew this project.');
    const now = new Date();

    if (r.data.decision === 'APPROVE') {
      // consent is checked live; if identity cannot answer, nothing is approved
      const child = (await this.identity.lookup([p.childId])).get(p.childId);
      if (!child?.consents.PUBLISH_WORK)
        throw new ConflictException({
          message: 'The parent has not allowed publishing work.',
          code: 'NO_WORK_CONSENT',
        });
      if (r.data.showsChild && !child.consents.PUBLISH_IMAGE)
        throw new ConflictException({
          message: 'The parent has not allowed photos of the child.',
          code: 'NO_IMAGE_CONSENT',
        });
      await this.prisma.$transaction([
        this.prisma.project.update({
          where: { id },
          data: {
            status: 'APPROVED',
            showsChild: r.data.showsChild,
            reviewNote: r.data.note,
            reviewedBy: me.sub,
            reviewedAt: now,
            publishedAt: p.publishedAt ?? now,
          },
        }),
        ...this.reviewEvent(p, true),
      ]);
    } else {
      await this.prisma.$transaction([
        this.prisma.project.update({
          where: { id },
          data: {
            status: 'REJECTED',
            reviewNote: r.data.note,
            reviewedBy: me.sub,
            reviewedAt: now,
            publishedAt: null,
          },
        }),
        ...this.reviewEvent(p, false),
      ]);
    }
    await this.audit.record(
      {
        action: r.data.decision === 'APPROVE' ? 'project.approved' : 'project.rejected',
        actorId: me.sub,
        targetType: 'project',
        targetId: id,
      },
      ctx,
    );
    return this.adminGet(id);
  }

  // ---------- the public ----------

  /** Fails closed: if consents cannot be read, the gallery is unavailable rather than wrong. */
  async publicList(q: { category?: unknown }): Promise<PublicProject[]> {
    const category = PROJECT_CATEGORIES.find((c) => c === q.category);
    const rows = await this.prisma.project.findMany({
      where: { status: 'APPROVED', ...(category ? { category } : {}) },
      include: withImages,
      orderBy: { publishedAt: 'desc' },
      take: 60,
    });
    const children = await this.identity.lookup(rows.map((p) => p.childId));
    return rows.flatMap((p) => {
      const v = visibility(p, children.get(p.childId));
      return v.visible ? [this.publicView(p, v.nameShown)] : [];
    });
  }

  private publicView(p: WithImages, nameShown: boolean): PublicProject {
    return {
      id: p.id,
      category: p.category,
      title: p.title,
      description: p.description,
      childName: nameShown ? p.childName : null,
      publishedAt: p.publishedAt!.toISOString(),
      images: p.images.map((i) => ({ id: i.id })),
    };
  }

  private async visibleProject(id: string) {
    const p = await this.prisma.project.findUnique({ where: { id }, include: withImages });
    if (!p || p.status !== 'APPROVED') throw new NotFoundException('Project not found.');
    const v = visibility(p, (await this.identity.lookup([p.childId])).get(p.childId));
    if (!v.visible) throw new NotFoundException('Project not found.');
    return { p, v };
  }

  async publicGet(id: string): Promise<PublicProject> {
    const { p, v } = await this.visibleProject(id);
    return this.publicView(p, v.nameShown);
  }

  // ---------- photos ----------

  private async open(img: ProjectImage | null) {
    if (!img) throw new NotFoundException('Photo not found.');
    const stored = await this.storage.get(img.key);
    return { ...stored, mime: img.mime, size: img.size };
  }

  async publicImage(projectId: string, imageId: string) {
    const { p } = await this.visibleProject(projectId);
    return this.open(p.images.find((i) => i.id === imageId) ?? null);
  }

  async childImage(childId: string, imageId: string) {
    return this.open(await this.prisma.projectImage.findFirst({ where: { id: imageId, childId } }));
  }

  async parentImage(parentId: string, imageId: string) {
    return this.open(
      await this.prisma.projectImage.findFirst({ where: { id: imageId, project: { parentId } } }),
    );
  }

  async staffImage(imageId: string) {
    return this.open(
      await this.prisma.projectImage.findFirst({
        where: { id: imageId, projectId: { not: null } },
      }),
    );
  }
}
