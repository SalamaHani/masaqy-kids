import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  ACTIVITIES,
  activityBySlug,
  ageFromBirthYear,
  SESSION_MAX_SECONDS,
  type AccessTokenClaims,
  type ActivitySkill,
  type ActivityUsage,
  type ChildActivityLog,
  type SessionStarted,
  type SmartCenterHome,
} from '@masaqy/contracts';
import { z } from 'zod';
import { PrismaService } from './common';
import { PEERS, type Peers } from './peers';

const NEW_FOR_DAYS = 60;
const POPULAR_DAYS = 30;

const finishSchema = z
  .object({
    durationSec: z.number().int().min(0).max(SESSION_MAX_SECONDS),
    completed: z.boolean().default(false),
    level: z.number().int().min(1).max(100).optional(),
    score: z.number().int().min(0).max(1_000_000).optional(),
  })
  .strict();

export function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body);
  if (!r.success)
    throw new BadRequestException({
      message: r.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`),
    });
  return r.data;
}

/** The child id and parent id from a child token (the gateway lets only child tokens in). */
export function childOf(me: AccessTokenClaims): { childId: string; parentId: string } {
  if (me.scope !== 'child' || !me.pid) throw new BadRequestException('A child session is needed.');
  return { childId: me.sub, parentId: me.pid };
}

@Injectable()
export class CenterService {
  private readonly logger = new Logger(CenterService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PEERS) private readonly peers: Peers,
  ) {}

  /** The Smart Center home for one child (§5.1): every activity with the child's own use. */
  async home(me: AccessTokenClaims, now = new Date()): Promise<SmartCenterHome> {
    const { childId } = childOf(me);
    const since = new Date(now.getTime() - POPULAR_DAYS * 86_400_000);
    const [child, mine, latest, popular] = await Promise.all([
      this.peers.child(childId).catch((err: unknown) => {
        this.logger.warn({ err }, 'identity unavailable: age unknown');
        return null;
      }),
      this.prisma.activitySession.groupBy({
        by: ['activity'],
        where: { childId },
        _count: { _all: true },
        _sum: { durationSec: true },
        _max: { startedAt: true },
      }),
      this.prisma.activitySession.findMany({
        where: { childId },
        orderBy: { startedAt: 'desc' },
        distinct: ['activity'],
        select: { activity: true, completed: true },
      }),
      this.prisma.activitySession.groupBy({
        by: ['activity'],
        where: { startedAt: { gte: since } },
        _count: { _all: true },
        orderBy: { _count: { activity: 'desc' } },
      }),
    ]);
    const completedCounts = await this.prisma.activitySession.groupBy({
      by: ['activity'],
      where: { childId, completed: true },
      _count: { _all: true },
    });
    const age = child ? ageFromBirthYear(child.birthYear, now) : null;
    return {
      age,
      popular: popular.map((p) => p.activity).filter((s) => activityBySlug(s)?.live),
      activities: ACTIVITIES.map((a) => {
        const used = mine.find((m) => m.activity === a.slug);
        const usage: ActivityUsage = {
          sessions: used?._count._all ?? 0,
          minutes: Math.round((used?._sum.durationSec ?? 0) / 60),
          lastUsedAt: used?._max.startedAt?.toISOString() ?? null,
          inProgress: latest.find((l) => l.activity === a.slug)?.completed === false,
          completed: completedCounts.find((c) => c.activity === a.slug)?._count._all ?? 0,
        };
        return {
          slug: a.slug,
          usage,
          isNew: now.getTime() - Date.parse(a.addedOn) < NEW_FOR_DAYS * 86_400_000,
          forMyAge: age === null ? true : age >= a.ageMin && age <= a.ageMax,
        };
      }),
    };
  }

  async start(me: AccessTokenClaims, body: unknown): Promise<SessionStarted> {
    const { childId, parentId } = childOf(me);
    const { activity } = parse(z.object({ activity: z.string().max(40) }).strict(), body);
    const a = activityBySlug(activity);
    if (!a) throw new NotFoundException('Unknown activity.');
    if (!a.live) throw new BadRequestException('This activity is coming soon.');
    const row = await this.prisma.activitySession.create({
      data: { childId, parentId, activity },
      select: { id: true },
    });
    return { id: row.id };
  }

  /**
   * Records how a session went. Can be called again (the page reports on save and when it is
   * left): the duration only grows, and "completed" never goes back. The clock caps what a
   * browser can claim.
   */
  async finish(me: AccessTokenClaims, id: string, body: unknown, now = new Date()) {
    const { childId } = childOf(me);
    const input = parse(finishSchema, body);
    const s = await this.prisma.activitySession.findFirst({ where: { id, childId } });
    if (!s) throw new NotFoundException('Session not found.');
    const elapsed = Math.floor((now.getTime() - s.startedAt.getTime()) / 1000) + 5;
    const durationSec = Math.max(
      s.durationSec,
      Math.min(input.durationSec, elapsed, SESSION_MAX_SECONDS),
    );
    await this.prisma.activitySession.update({
      where: { id },
      data: {
        durationSec,
        completed: s.completed || input.completed,
        level: input.level !== undefined ? Math.max(s.level ?? 0, input.level) : s.level,
        score: input.score !== undefined ? Math.max(s.score ?? 0, input.score) : s.score,
      },
    });
    return { ok: true };
  }

  // ---------- the parent (§5.11) ----------

  /** Throws 404 unless the child exists and belongs to this parent. */
  async assertParent(parentId: string, childId: string): Promise<void> {
    const child = await this.peers.child(childId);
    if (!child || child.parentId !== parentId) throw new NotFoundException('Child not found.');
  }

  /** What the child did, for their parent only. About the child's own progress, no ranking. */
  async log(parentId: string, childId: string): Promise<Omit<ChildActivityLog, 'artworks'>> {
    await this.assertParent(parentId, childId);
    const [by, completed, results] = await Promise.all([
      this.prisma.activitySession.groupBy({
        by: ['activity'],
        where: { childId },
        _count: { _all: true },
        _sum: { durationSec: true },
        _max: { startedAt: true, level: true },
      }),
      this.prisma.activitySession.groupBy({
        by: ['activity'],
        where: { childId, completed: true },
        _count: { _all: true },
      }),
      this.prisma.activityResult.findMany({
        where: { childId },
        select: { activity: true, key: true },
      }),
    ]);
    // the highest level finished (level games use keys "1"…"n")
    const best = (slug: string) => {
      const levels = results
        .filter((r) => r.activity === slug && /^\d+$/.test(r.key))
        .map((r) => Number(r.key));
      return levels.length ? Math.max(...levels) : null;
    };
    const activities = by
      .filter((b) => activityBySlug(b.activity))
      .map((b) => ({
        slug: b.activity,
        sessions: b._count._all,
        minutes: Math.round((b._sum.durationSec ?? 0) / 60),
        completed: completed.find((c) => c.activity === b.activity)?._count._all ?? 0,
        lastUsedAt: b._max.startedAt?.toISOString() ?? null,
        bestLevel: best(b.activity) ?? b._max.level ?? null,
        resultsDone: results.filter((r) => r.activity === b.activity).length,
      }))
      .sort((x, y) => (y.lastUsedAt ?? '').localeCompare(x.lastUsedAt ?? ''));
    const skills = new Map<ActivitySkill, number>();
    for (const a of activities)
      for (const s of activityBySlug(a.slug)!.skills)
        skills.set(s, (skills.get(s) ?? 0) + a.minutes);
    return {
      childId,
      activities,
      totalMinutes: activities.reduce((n, a) => n + a.minutes, 0),
      skills: [...skills]
        .map(([skill, minutes]) => ({ skill, minutes }))
        .sort((x, y) => y.minutes - x.minutes),
    };
  }
}
