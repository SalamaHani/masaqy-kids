import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  PAGE_KEYS,
  type FaqCategory,
  type PageKey,
  type SectionContent,
  type SectionType,
  type SiteSettings,
} from '@masaqy/contracts';
import { Prisma, type FaqItem, type Page, type Section } from '../../generated/prisma';
import { z } from 'zod';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { emptyContent, mediaIdsOf, parseSectionContent } from './section-content';

export const MAX_SECTIONS_PER_PAGE = 30;

export function assertPageKey(key: string): asserts key is PageKey {
  if (!(PAGE_KEYS as readonly string[]).includes(key))
    throw new NotFoundException('Page not found.');
}

function toSection(s: Section) {
  return {
    id: s.id,
    key: s.key,
    type: s.type,
    position: s.position,
    visible: s.visible,
    content: s.content as unknown as SectionContent,
  };
}

function toPage(p: Page & { sections: Section[] }) {
  return {
    key: p.key,
    title: { ar: p.titleAr, en: p.titleEn },
    description: { ar: p.descriptionAr, en: p.descriptionEn },
    published: p.published,
    updatedAt: p.updatedAt,
    sections: p.sections.map(toSection),
  };
}

function toFaq(f: FaqItem) {
  return {
    id: f.id,
    category: f.category,
    question: { ar: f.questionAr, en: f.questionEn },
    answer: { ar: f.answerAr, en: f.answerEn },
    position: f.position,
    published: f.published,
  };
}

const settingsSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .max(20)
      .regex(/^(\+[1-9]\d{7,14})?$/, 'phone must be international, like +966501234567'),
    email: z.union([z.literal(''), z.string().trim().email().max(254)]),
    whatsapp: z
      .string()
      .trim()
      .max(20)
      .regex(/^(\+[1-9]\d{7,14})?$/, 'WhatsApp must be international, like +966501234567'),
    address: z.object({ ar: z.string().trim().max(300), en: z.string().trim().max(300) }).strict(),
    socials: z
      .object(
        Object.fromEntries(
          ['instagram', 'x', 'tiktok', 'snapchat', 'youtube', 'linkedin'].map((k) => [
            k,
            z.union([
              z.literal(''),
              z
                .string()
                .trim()
                .max(300)
                .regex(/^https:\/\/[^\s"'<>\\]+$/, `${k} must be an https:// link`),
            ]),
          ]),
        ) as unknown as Record<keyof SiteSettings['socials'], z.ZodTypeAny>,
      )
      .strict(),
  })
  .strict();

export const EMPTY_SETTINGS: SiteSettings = {
  phone: '',
  email: '',
  whatsapp: '',
  address: { ar: '', en: '' },
  socials: { instagram: '', x: '', tiktok: '', snapchat: '', youtube: '', linkedin: '' },
};

@Injectable()
export class CmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---------- public ----------

  /** A published page with its visible sections only. */
  async publicPage(key: string) {
    assertPageKey(key);
    const page = await this.prisma.page.findUnique({
      where: { key },
      include: { sections: { where: { visible: true }, orderBy: { position: 'asc' } } },
    });
    if (!page || !page.published) throw new NotFoundException('Page not found.');
    const view = toPage(page);
    // size + alt text of every image the page shows, so the site renders them without extra calls
    const ids = [...new Set(view.sections.flatMap((s) => mediaIdsOf(s.content)))];
    const assets = ids.length
      ? await this.prisma.mediaAsset.findMany({ where: { id: { in: ids } } })
      : [];
    const media = Object.fromEntries(
      assets.map((a) => [
        a.id,
        { width: a.width, height: a.height, alt: { ar: a.altAr, en: a.altEn } },
      ]),
    );
    return { ...view, media };
  }

  async publicFaq(category?: FaqCategory) {
    const rows = await this.prisma.faqItem.findMany({
      where: { published: true, category },
      orderBy: [{ category: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toFaq);
  }

  async settings(): Promise<SiteSettings> {
    const row = await this.prisma.siteSetting.findUnique({ where: { id: 1 } });
    return { ...EMPTY_SETTINGS, ...((row?.data as Partial<SiteSettings> | undefined) ?? {}) };
  }

  // ---------- admin: pages & sections ----------

  async listPages() {
    const pages = await this.prisma.page.findMany({
      orderBy: { key: 'asc' },
      include: { _count: { select: { sections: true } } },
    });
    return pages.map((p) => ({
      key: p.key,
      title: { ar: p.titleAr, en: p.titleEn },
      published: p.published,
      updatedAt: p.updatedAt,
      sectionCount: p._count.sections,
    }));
  }

  async adminPage(key: string) {
    assertPageKey(key);
    const page = await this.prisma.page.findUnique({
      where: { key },
      include: { sections: { orderBy: { position: 'asc' } } },
    });
    if (!page) throw new NotFoundException('Page not found.');
    return toPage(page);
  }

  async updatePage(
    key: string,
    dto: {
      titleAr?: string;
      titleEn?: string;
      descriptionAr?: string;
      descriptionEn?: string;
      published?: boolean;
    },
    actorId: string,
    ctx: RequestContext,
  ) {
    assertPageKey(key);
    await this.prisma.page.update({ where: { key }, data: { ...dto, updatedBy: actorId } });
    await this.audit.record(
      {
        action: 'cms.page_updated',
        actorId,
        targetType: 'page',
        targetId: key,
        metadata: { fields: Object.keys(dto) },
      },
      ctx,
    );
    return this.adminPage(key);
  }

  async addSection(pageKey: string, type: SectionType, actorId: string, ctx: RequestContext) {
    assertPageKey(pageKey);
    const count = await this.prisma.section.count({ where: { pageKey } });
    if (count >= MAX_SECTIONS_PER_PAGE)
      throw new BadRequestException(`A page can have up to ${MAX_SECTIONS_PER_PAGE} sections.`);
    const section = await this.prisma.section.create({
      data: {
        pageKey,
        type,
        key: `${type.toLowerCase()}-${Date.now().toString(36)}`,
        position: count,
        content: emptyContent(type) as unknown as Prisma.InputJsonObject,
      },
    });
    await this.touch(pageKey, actorId);
    await this.audit.record(
      {
        action: 'cms.section_added',
        actorId,
        targetType: 'section',
        targetId: section.id,
        metadata: { pageKey, type },
      },
      ctx,
    );
    return toSection(section);
  }

  async updateSection(
    id: string,
    dto: { content?: unknown; visible?: boolean },
    actorId: string,
    ctx: RequestContext,
  ) {
    const section = await this.prisma.section.findUnique({ where: { id } });
    if (!section) throw new NotFoundException('Section not found.');

    let content: SectionContent | undefined;
    if (dto.content !== undefined) {
      const parsed = parseSectionContent(section.type, dto.content);
      if (!parsed.success) {
        throw new BadRequestException({
          message: parsed.error.issues.map((i) => `${i.path.join('.') || 'content'}: ${i.message}`),
        });
      }
      content = parsed.data as SectionContent;
      await this.assertMediaExists(mediaIdsOf(content));
    }

    const updated = await this.prisma.section.update({
      where: { id },
      data: {
        ...(content ? { content: content as unknown as Prisma.InputJsonObject } : {}),
        ...(dto.visible !== undefined ? { visible: dto.visible } : {}),
      },
    });
    await this.touch(section.pageKey, actorId);
    await this.audit.record(
      {
        action: 'cms.section_updated',
        actorId,
        targetType: 'section',
        targetId: id,
        metadata: { pageKey: section.pageKey },
      },
      ctx,
    );
    return toSection(updated);
  }

  /** Sets the order of all sections of a page. The id list must be exactly the page's sections. */
  async reorder(pageKey: string, ids: string[], actorId: string, ctx: RequestContext) {
    assertPageKey(pageKey);
    const current = await this.prisma.section.findMany({
      where: { pageKey },
      select: { id: true },
    });
    const known = new Set(current.map((s) => s.id));
    if (
      ids.length !== known.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => known.has(id))
    ) {
      throw new BadRequestException('Send every section of this page exactly once.');
    }
    await this.prisma.$transaction(
      ids.map((id, position) => this.prisma.section.update({ where: { id }, data: { position } })),
    );
    await this.touch(pageKey, actorId);
    await this.audit.record(
      { action: 'cms.sections_reordered', actorId, targetType: 'page', targetId: pageKey },
      ctx,
    );
    return this.adminPage(pageKey);
  }

  async deleteSection(id: string, actorId: string, ctx: RequestContext) {
    const section = await this.prisma.section.findUnique({ where: { id } });
    if (!section) throw new NotFoundException('Section not found.');
    await this.prisma.$transaction(async (tx) => {
      await tx.section.delete({ where: { id } });
      const rest = await tx.section.findMany({
        where: { pageKey: section.pageKey },
        orderBy: { position: 'asc' },
      });
      for (const [position, s] of rest.entries()) {
        if (s.position !== position)
          await tx.section.update({ where: { id: s.id }, data: { position } });
      }
    });
    await this.touch(section.pageKey, actorId);
    await this.audit.record(
      {
        action: 'cms.section_deleted',
        actorId,
        targetType: 'section',
        targetId: id,
        metadata: { pageKey: section.pageKey },
      },
      ctx,
    );
  }

  private async touch(pageKey: string, actorId: string) {
    await this.prisma.page.update({ where: { key: pageKey }, data: { updatedBy: actorId } });
  }

  private async assertMediaExists(ids: string[]) {
    if (!ids.length) return;
    const found = await this.prisma.mediaAsset.count({ where: { id: { in: ids } } });
    if (found !== new Set(ids).size)
      throw new BadRequestException('An image in this section no longer exists.');
  }

  // ---------- admin: FAQ ----------

  async adminFaq() {
    const rows = await this.prisma.faqItem.findMany({
      orderBy: [{ category: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toFaq);
  }

  async createFaq(dto: FaqInput, actorId: string, ctx: RequestContext) {
    const item = await this.prisma.faqItem.create({ data: dto });
    await this.audit.record(
      { action: 'cms.faq_created', actorId, targetType: 'faq', targetId: item.id },
      ctx,
    );
    return toFaq(item);
  }

  async updateFaq(id: string, dto: Partial<FaqInput>, actorId: string, ctx: RequestContext) {
    await this.faqOr404(id);
    const item = await this.prisma.faqItem.update({ where: { id }, data: dto });
    await this.audit.record(
      {
        action: 'cms.faq_updated',
        actorId,
        targetType: 'faq',
        targetId: id,
        metadata: { fields: Object.keys(dto) },
      },
      ctx,
    );
    return toFaq(item);
  }

  async deleteFaq(id: string, actorId: string, ctx: RequestContext) {
    await this.faqOr404(id);
    await this.prisma.faqItem.delete({ where: { id } });
    await this.audit.record(
      { action: 'cms.faq_deleted', actorId, targetType: 'faq', targetId: id },
      ctx,
    );
  }

  private async faqOr404(id: string) {
    if (!(await this.prisma.faqItem.findUnique({ where: { id }, select: { id: true } }))) {
      throw new NotFoundException('Question not found.');
    }
  }

  // ---------- admin: settings ----------

  async updateSettings(input: unknown, actorId: string, ctx: RequestContext) {
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) {
      throw new BadRequestException({
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
    }
    const data = parsed.data as unknown as Prisma.InputJsonObject;
    await this.prisma.siteSetting.upsert({
      where: { id: 1 },
      update: { data, updatedBy: actorId },
      create: { id: 1, data, updatedBy: actorId },
    });
    await this.audit.record(
      { action: 'cms.settings_updated', actorId, targetType: 'settings', targetId: '1' },
      ctx,
    );
    return this.settings();
  }
}

export interface FaqInput {
  category: FaqCategory;
  questionAr: string;
  questionEn: string;
  answerAr: string;
  answerEn: string;
  position: number;
  published: boolean;
}
