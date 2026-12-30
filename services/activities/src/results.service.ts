import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  activityBySlug,
  LEVEL_COUNTS,
  SCIENCE_EXPERIMENTS,
  type AccessTokenClaims,
  type ActivityProgress,
  type ActivityResultView,
} from '@masaqy/contracts';
import { z } from 'zod';
import type { ActivityResult } from '../generated/prisma';
import { childOf, parse } from './center.service';
import { PrismaService } from './common';

const resultSchema = z
  .object({
    activity: z.string().max(40),
    key: z.string().min(1).max(64),
    stars: z.number().int().min(1).max(3),
    score: z.number().int().min(0).max(1_000_000),
  })
  .strict();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function resultView(r: ActivityResult): ActivityResultView {
  return {
    key: r.key,
    stars: r.stars,
    bestScore: r.bestScore,
    plays: r.plays,
    firstCompletedAt: r.firstCompletedAt.toISOString(),
  };
}

/**
 * Finished levels, experiments and stories (Step 19, ADR 0019): the child's best result for each,
 * so the games can show stars, open the next level and pick up where the child stopped.
 */
@Injectable()
export class ResultsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Which keys an activity accepts; levels must be played in order. */
  private async checkKey(childId: string, activity: string, key: string): Promise<void> {
    const levels = LEVEL_COUNTS[activity];
    if (levels) {
      const n = /^\d{1,2}$/.test(key) ? Number(key) : 0;
      if (n < 1 || n > levels) throw new BadRequestException(`key: a level from 1 to ${levels}`);
      if (n > 1) {
        const prev = await this.prisma.activityResult.findUnique({
          where: { childId_activity_key: { childId, activity, key: String(n - 1) } },
          select: { id: true },
        });
        if (!prev)
          throw new BadRequestException({
            message: 'Finish the previous level first.',
            code: 'LEVEL_LOCKED',
          });
      }
      return;
    }
    if (activity === 'science-lab') {
      if (!(SCIENCE_EXPERIMENTS as readonly string[]).includes(key))
        throw new BadRequestException('key: unknown experiment');
      return;
    }
    if (activity === 'smart-stories') {
      if (
        !UUID.test(key) ||
        !(await this.prisma.story.findFirst({
          where: { id: key, published: true },
          select: { id: true },
        }))
      )
        throw new BadRequestException('key: unknown story');
      return;
    }
    throw new BadRequestException('This activity has no levels.');
  }

  async record(me: AccessTokenClaims, body: unknown): Promise<ActivityResultView> {
    const { childId, parentId } = childOf(me);
    const input = parse(resultSchema, body);
    const a = activityBySlug(input.activity);
    if (!a?.live) throw new NotFoundException('Unknown activity.');
    await this.checkKey(childId, input.activity, input.key);
    const where = { childId_activity_key: { childId, activity: input.activity, key: input.key } };
    // two quick saves of the same level are fine: the unique key makes the second an update
    const row = await this.prisma.$transaction(async (tx) => {
      const old = await tx.activityResult.findUnique({ where });
      if (!old)
        return tx.activityResult.create({
          data: {
            childId,
            parentId,
            activity: input.activity,
            key: input.key,
            stars: input.stars,
            bestScore: input.score,
          },
        });
      return tx.activityResult.update({
        where,
        data: {
          stars: Math.max(old.stars, input.stars),
          bestScore: Math.max(old.bestScore, input.score),
          plays: { increment: 1 },
        },
      });
    });
    return resultView(row);
  }

  async progress(me: AccessTokenClaims, activity: string): Promise<ActivityProgress> {
    const { childId } = childOf(me);
    if (!activityBySlug(activity)) throw new NotFoundException('Unknown activity.');
    const rows = await this.prisma.activityResult.findMany({
      where: { childId, activity },
      orderBy: { firstCompletedAt: 'asc' },
    });
    return { activity, results: rows.map(resultView) };
  }
}
