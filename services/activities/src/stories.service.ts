import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  SCENE_ACTORS,
  SCENE_BACKDROPS,
  STORY_MAX_PAGES,
  STORY_MAX_QUESTIONS,
  STORY_TEXT_MAX,
  type AccessTokenClaims,
  type AdminStory,
  type StoryContent,
  type StorySummary,
  type StoryView,
} from '@masaqy/contracts';
import { z } from 'zod';
import type { Story } from '../generated/prisma';
import { childOf, parse } from './center.service';
import { AuditService, PrismaService, type RequestContext } from './common';
import { PEERS, type Peers } from './peers';
import { resultView } from './results.service';

const bi = (max: number) =>
  z
    .object({ ar: z.string().trim().min(1).max(max), en: z.string().trim().min(1).max(max) })
    .strict();

const scene = z
  .object({
    bg: z.enum(SCENE_BACKDROPS),
    actors: z
      .array(
        z
          .object({
            a: z.enum(SCENE_ACTORS),
            x: z.number().min(0).max(100),
            y: z.number().min(0).max(100),
            s: z.number().min(5).max(80),
          })
          .strict(),
      )
      .max(6),
  })
  .strict();

const content = z
  .object({
    v: z.literal(1),
    pages: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9-]{1,20}$/),
            text: bi(STORY_TEXT_MAX),
            scene,
            choices: z
              .array(z.object({ label: bi(80), to: z.string().max(20) }).strict())
              .max(3)
              .optional(),
            end: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(STORY_MAX_PAGES),
    questions: z
      .array(
        z
          .object({
            q: bi(200),
            options: z.array(bi(80)).min(2).max(4),
            answer: z.number().int().min(0).max(3),
          })
          .strict(),
      )
      .max(STORY_MAX_QUESTIONS),
  })
  .strict()
  .superRefine((c, ctx) => {
    const ids = new Set<string>();
    c.pages.forEach((p, i) => {
      if (ids.has(p.id))
        ctx.addIssue({ code: 'custom', path: ['pages', i, 'id'], message: 'duplicate page id' });
      ids.add(p.id);
    });
    c.pages.forEach((p, i) =>
      p.choices?.forEach((ch, j) => {
        if (!ids.has(ch.to))
          ctx.addIssue({
            code: 'custom',
            path: ['pages', i, 'choices', j, 'to'],
            message: 'no page with this id',
          });
      }),
    );
    c.questions.forEach((q, i) => {
      if (q.answer >= q.options.length)
        ctx.addIssue({
          code: 'custom',
          path: ['questions', i, 'answer'],
          message: 'no such option',
        });
    });
  });

const age = z.number().int().min(3).max(16);
const storyFields = z
  .object({
    slug: z.string().regex(/^[a-z0-9-]{2,60}$/),
    titleAr: z.string().trim().min(1).max(80),
    titleEn: z.string().trim().min(1).max(80),
    summaryAr: z.string().trim().min(1).max(300),
    summaryEn: z.string().trim().min(1).max(300),
    ageMin: age,
    ageMax: age,
    isFree: z.boolean().default(true),
    published: z.boolean().default(false),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
    content,
  })
  .strict();

export type StoryInput = z.input<typeof storyFields>;

/** Content as stored and returned (checked once more, so seeds follow the same rules). */
export function checkContent(c: unknown): StoryContent {
  return parse(content, c) as StoryContent;
}

function summary(s: Story, locked: boolean): Omit<StorySummary, 'result'> {
  const c = s.content as unknown as StoryContent;
  return {
    id: s.id,
    slug: s.slug,
    title: { ar: s.titleAr, en: s.titleEn },
    summary: { ar: s.summaryAr, en: s.summaryEn },
    ageMin: s.ageMin,
    ageMax: s.ageMax,
    isFree: s.isFree,
    locked,
    cover: c.pages[0]!.scene,
    pages: c.pages.length,
  };
}

function adminView(s: Story): AdminStory {
  const { locked: _l, ...rest } = summary(s, false);
  return {
    ...rest,
    content: s.content as unknown as StoryContent,
    published: s.published,
    sortOrder: s.sortOrder,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

@Injectable()
export class StoriesService {
  private readonly logger = new Logger(StoriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(PEERS) private readonly peers: Peers,
  ) {}

  private member(childId: string): Promise<boolean> {
    return this.peers.isMember(childId).catch((err: unknown) => {
      this.logger.warn({ err }, 'membership unknown: members-only stories stay locked');
      return false;
    });
  }

  // ---------- the child ----------

  async list(me: AccessTokenClaims): Promise<StorySummary[]> {
    const { childId } = childOf(me);
    const [rows, member, results] = await Promise.all([
      this.prisma.story.findMany({
        where: { published: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.member(childId),
      this.prisma.activityResult.findMany({ where: { childId, activity: 'smart-stories' } }),
    ]);
    return rows.map((s) => {
      const r = results.find((x) => x.key === s.id);
      return { ...summary(s, !s.isFree && !member), result: r ? resultView(r) : null };
    });
  }

  async get(me: AccessTokenClaims, id: string): Promise<StoryView> {
    const { childId } = childOf(me);
    const s = await this.prisma.story.findFirst({ where: { id, published: true } });
    if (!s) throw new NotFoundException('Story not found.');
    if (!s.isFree && !(await this.member(childId)))
      throw new ForbiddenException({ message: 'This story is for members.', code: 'MEMBERS_ONLY' });
    const r = await this.prisma.activityResult.findUnique({
      where: { childId_activity_key: { childId, activity: 'smart-stories', key: id } },
    });
    return {
      ...summary(s, false),
      result: r ? resultView(r) : null,
      content: s.content as unknown as StoryContent,
    };
  }

  // ---------- staff ----------

  async adminList(): Promise<AdminStory[]> {
    const rows = await this.prisma.story.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    return rows.map(adminView);
  }

  async adminGet(id: string): Promise<AdminStory> {
    const s = await this.prisma.story.findUnique({ where: { id } });
    if (!s) throw new NotFoundException('Story not found.');
    return adminView(s);
  }

  async create(me: AccessTokenClaims, body: unknown, ctx: RequestContext): Promise<AdminStory> {
    const data = parse(storyFields, body);
    if (data.ageMin > data.ageMax) throw new BadRequestException('ageMin: must not exceed ageMax');
    if (await this.prisma.story.findUnique({ where: { slug: data.slug } }))
      throw new ConflictException({
        message: 'A story with this slug exists.',
        code: 'SLUG_TAKEN',
      });
    const s = await this.prisma.story.create({
      data: { ...data, content: data.content as object, createdBy: me.sub },
    });
    await this.audit.record(
      { action: 'story.created', actorId: me.sub, targetType: 'story', targetId: s.id },
      ctx,
    );
    return adminView(s);
  }

  async update(
    me: AccessTokenClaims,
    id: string,
    body: unknown,
    ctx: RequestContext,
  ): Promise<AdminStory> {
    const patch = parse(storyFields.partial().strict(), body);
    const s = await this.prisma.story.findUnique({ where: { id } });
    if (!s) throw new NotFoundException('Story not found.');
    if ((patch.ageMin ?? s.ageMin) > (patch.ageMax ?? s.ageMax))
      throw new BadRequestException('ageMin: must not exceed ageMax');
    if (
      patch.slug &&
      patch.slug !== s.slug &&
      (await this.prisma.story.findUnique({ where: { slug: patch.slug } }))
    )
      throw new ConflictException({
        message: 'A story with this slug exists.',
        code: 'SLUG_TAKEN',
      });
    const { content: c, ...rest } = patch;
    const updated = await this.prisma.story.update({
      where: { id },
      data: { ...rest, ...(c ? { content: c as object } : {}) },
    });
    await this.audit.record(
      {
        action: 'story.updated',
        actorId: me.sub,
        targetType: 'story',
        targetId: id,
        metadata: { fields: Object.keys(patch) },
      },
      ctx,
    );
    return adminView(updated);
  }

  /** Children's results for it stay (they are their history). */
  async remove(me: AccessTokenClaims, id: string, ctx: RequestContext): Promise<void> {
    const res = await this.prisma.story.deleteMany({ where: { id } });
    if (!res.count) throw new NotFoundException('Story not found.');
    await this.audit.record(
      { action: 'story.deleted', actorId: me.sub, targetType: 'story', targetId: id },
      ctx,
    );
  }
}
