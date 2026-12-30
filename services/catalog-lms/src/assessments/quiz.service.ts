import { randomBytes, randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  gradeQuiz,
  type Answer,
  type AttemptResult,
  type LearnerQuestion,
  type QuestionContent,
  type QuestionResult,
  type QuizDefinition,
  type QuizQuestion,
} from '@masaqy/contracts';
import type { z } from 'zod';
import type { Prisma, QuizQuestion as QuestionRow } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { ContentService } from '../lessons/content.service';
import { LearnService } from '../lessons/learn.service';
import { L } from '../lessons/lesson-view';
import { attemptSchema, quizSchema, type QuestionInput } from './assessments.schemas';

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new BadRequestException({ message: issues(r.error) });
  return r.data;
}

/** Random short ids: an id never hints at which answer is right. */
const newId = () => randomBytes(4).toString('hex');

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Authoring input (answers by position) → stored content (answers by random id). */
function toContent(q: QuestionInput): QuestionContent {
  switch (q.kind) {
    case 'SINGLE': {
      const options = q.options.map((o) => ({ id: newId(), text: o.text }));
      return { kind: 'SINGLE', options, correct: options[q.correct]!.id };
    }
    case 'MULTIPLE': {
      const options = q.options.map((o) => ({ id: newId(), text: o.text }));
      return { kind: 'MULTIPLE', options, correct: q.correct.map((i) => options[i]!.id) };
    }
    case 'MATCHING':
      return {
        kind: 'MATCHING',
        pairs: q.pairs.map((p) => ({ id: newId(), left: p.left, right: p.right })),
      };
    case 'ORDERING':
      return { kind: 'ORDERING', items: q.items.map((o) => ({ id: newId(), text: o.text })) };
    case 'SHORT':
      return { kind: 'SHORT', accepted: q.accepted };
  }
}

/** Stored content → the authoring shape the admin editor holds. */
function toInput(row: QuestionRow) {
  const c = row.content as unknown as QuestionContent;
  const base = {
    prompt: L(row.promptAr, row.promptEn),
    imageFileId: row.imageFileId,
    points: row.points,
  };
  switch (c.kind) {
    case 'SINGLE':
      return {
        ...base,
        kind: c.kind,
        options: c.options.map((o) => ({ text: o.text })),
        correct: c.options.findIndex((o) => o.id === c.correct),
      };
    case 'MULTIPLE':
      return {
        ...base,
        kind: c.kind,
        options: c.options.map((o) => ({ text: o.text })),
        correct: c.options.flatMap((o, i) => (c.correct.includes(o.id) ? [i] : [])),
      };
    case 'MATCHING':
      return {
        ...base,
        kind: c.kind,
        pairs: c.pairs.map((p) => ({ left: p.left, right: p.right })),
      };
    case 'ORDERING':
      return { ...base, kind: c.kind, items: c.items.map((o) => ({ text: o.text })) };
    case 'SHORT':
      return { ...base, kind: c.kind, accepted: c.accepted };
  }
}

function toQuestion(row: QuestionRow): QuizQuestion {
  return {
    id: row.id,
    position: row.position,
    prompt: L(row.promptAr, row.promptEn),
    imageFileId: row.imageFileId,
    points: row.points,
    content: row.content as unknown as QuestionContent,
  };
}

/** What a child sees: no answer key, choices shuffled. */
function forLearner(q: QuizQuestion): LearnerQuestion {
  const c = q.content;
  const base = { id: q.id, prompt: q.prompt, imageFileId: q.imageFileId, points: q.points };
  switch (c.kind) {
    case 'SINGLE':
    case 'MULTIPLE':
      return { ...base, content: { kind: c.kind, options: shuffle(c.options) } };
    case 'MATCHING':
      return {
        ...base,
        content: {
          kind: 'MATCHING',
          left: c.pairs.map((p) => ({ id: p.id, text: p.left })),
          right: shuffle(c.pairs.map((p) => ({ id: p.id, text: p.right }))),
        },
      };
    case 'ORDERING':
      return { ...base, content: { kind: 'ORDERING', items: shuffle(c.items) } };
    case 'SHORT':
      return { ...base, content: { kind: 'SHORT' } };
  }
}

function attemptView(a: {
  number: number;
  score: number;
  maxScore: number;
  percent: number;
  passed: boolean;
  results: Prisma.JsonValue;
  submittedAt: Date;
}): AttemptResult {
  return {
    number: a.number,
    score: a.score,
    maxScore: a.maxScore,
    percent: a.percent,
    passed: a.passed,
    results: a.results as unknown as QuestionResult[],
    submittedAt: a.submittedAt.toISOString(),
  };
}

/**
 * Quizzes (ADR 0013). Staff save a quiz as a whole; children get it without the answer key and
 * with choices shuffled; every attempt is graded here and stored as a snapshot. Passing completes
 * the lesson.
 */
@Injectable()
export class QuizService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly learn: LearnService,
    private readonly content: ContentService,
  ) {}

  private async quizLesson(lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, type: true, published: true },
    });
    if (!lesson) throw new NotFoundException('Lesson not found.');
    if (lesson.type !== 'QUIZ') throw new BadRequestException('This lesson is not a quiz.');
    return lesson;
  }

  // ---------- staff ----------

  async adminGet(lessonId: string) {
    await this.quizLesson(lessonId);
    const quiz = await this.prisma.quiz.findUnique({
      where: { lessonId },
      include: {
        questions: { orderBy: { position: 'asc' } },
        _count: { select: { attempts: true } },
      },
    });
    return {
      passPercent: quiz?.passPercent ?? 60,
      maxAttempts: quiz?.maxAttempts ?? null,
      attempts: quiz?._count.attempts ?? 0,
      questions: (quiz?.questions ?? []).map((q) => ({ id: q.id, ...toInput(q) })),
    };
  }

  /** Replaces the whole quiz. Past attempts keep their own snapshot of results. */
  async save(lessonId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const lesson = await this.quizLesson(lessonId);
    const input = parse(quizSchema, body);
    if (lesson.published && input.questions.length === 0) {
      throw new ConflictException(
        'A published quiz needs at least one question. Unpublish the lesson first.',
      );
    }
    const imageIds = [
      ...new Set(input.questions.map((q) => q.imageFileId).filter((x): x is string => !!x)),
    ];
    if (imageIds.length) {
      const files = await this.prisma.lessonFile.findMany({
        where: { id: { in: imageIds } },
        select: { id: true, mime: true },
      });
      if (files.length !== imageIds.length || files.some((f) => !f.mime.startsWith('image/'))) {
        throw new BadRequestException('A question image must be an uploaded image file.');
      }
    }
    await this.prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.upsert({
        where: { lessonId },
        create: { lessonId, passPercent: input.passPercent, maxAttempts: input.maxAttempts },
        update: { passPercent: input.passPercent, maxAttempts: input.maxAttempts },
      });
      await tx.quizQuestion.deleteMany({ where: { quizId: quiz.id } });
      if (input.questions.length) {
        await tx.quizQuestion.createMany({
          data: input.questions.map((q, position) => ({
            quizId: quiz.id,
            position,
            kind: q.kind,
            promptAr: q.prompt.ar,
            promptEn: q.prompt.en,
            imageFileId: q.imageFileId,
            points: q.points,
            content: toContent(q) as unknown as Prisma.InputJsonValue,
          })),
        });
      }
    });
    await this.audit.record(
      {
        action: 'lms.quiz_saved',
        actorId,
        targetType: 'lesson',
        targetId: lessonId,
        metadata: { questions: input.questions.length },
      },
      ctx,
    );
    return this.adminGet(lessonId);
  }

  /** Publishing a quiz lesson needs at least one question (checked by the content service). */
  async questionCount(lessonId: string) {
    return this.prisma.quizQuestion.count({ where: { quiz: { lessonId } } });
  }

  // ---------- child ----------

  private async definition(lessonId: string): Promise<{ id: string; def: QuizDefinition }> {
    const quiz = await this.prisma.quiz.findUnique({
      where: { lessonId },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
    if (!quiz || !quiz.questions.length) throw new NotFoundException('This quiz is not ready yet.');
    return {
      id: quiz.id,
      def: {
        passPercent: quiz.passPercent,
        maxAttempts: quiz.maxAttempts,
        questions: quiz.questions.map(toQuestion),
      },
    };
  }

  async forChild(childId: string, lessonId: string) {
    const { lesson, enrollment } = await this.learn.access(childId, lessonId);
    if (lesson.type !== 'QUIZ') throw new NotFoundException('Quiz not found.');
    const { id, def } = await this.definition(lessonId);
    const attempts = await this.prisma.quizAttempt.findMany({
      where: { quizId: id, enrollmentId: enrollment.id },
      orderBy: { number: 'desc' },
    });
    return {
      lessonId,
      passPercent: def.passPercent,
      maxAttempts: def.maxAttempts,
      attemptsUsed: attempts.length,
      bestPercent: attempts.length ? Math.max(...attempts.map((a) => a.percent)) : null,
      passed: attempts.some((a) => a.passed),
      questions: def.questions.map(forLearner),
      lastAttempt: attempts[0] ? attemptView(attempts[0]) : null,
    };
  }

  /** A question picture, only for a child who may take this quiz. */
  async image(childId: string, lessonId: string, fileId: string, range?: string) {
    const { lesson } = await this.learn.access(childId, lessonId);
    if (lesson.type !== 'QUIZ') throw new NotFoundException('Image not found.');
    const used = await this.prisma.quizQuestion.count({
      where: { imageFileId: fileId, quiz: { lessonId } },
    });
    if (!used) throw new NotFoundException('Image not found.');
    return this.content.openFile(fileId, range);
  }

  async attempt(childId: string, lessonId: string, body: unknown) {
    const { lesson, enrollment } = await this.learn.access(childId, lessonId);
    if (lesson.type !== 'QUIZ') throw new NotFoundException('Quiz not found.');
    if (enrollment.status !== 'ACTIVE') throw new ForbiddenException('This course is finished.');
    const { answers } = parse(attemptSchema, body);
    const { id, def } = await this.definition(lessonId);
    const graded = gradeQuiz(def, answers as Record<string, Answer>);

    const saved = await this.prisma
      .$transaction(async (tx) => {
        const used = await tx.quizAttempt.count({
          where: { quizId: id, enrollmentId: enrollment.id },
        });
        if (def.maxAttempts !== null && used >= def.maxAttempts)
          throw new ConflictException('No attempts left for this quiz.');
        const row = await tx.quizAttempt.create({
          data: {
            quizId: id,
            enrollmentId: enrollment.id,
            number: used + 1,
            answers: answers as unknown as Prisma.InputJsonValue,
            results: graded.results as unknown as Prisma.InputJsonValue,
            score: graded.score,
            maxScore: graded.maxScore,
            percent: graded.percent,
            passed: graded.passed,
          },
        });
        if (graded.passed) {
          // passing completes the lesson; the first completion time is kept
          const key = { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } };
          const p = await tx.lessonProgress.findUnique({ where: key });
          if (p?.status !== 'COMPLETED') {
            await tx.lessonProgress.upsert({
              where: key,
              create: {
                enrollmentId: enrollment.id,
                lessonId,
                status: 'COMPLETED',
                completedAt: new Date(),
              },
              update: { status: 'COMPLETED', completedAt: new Date() },
            });
          }
        }
        return row;
      })
      .catch((err: unknown) => {
        // two attempts sent at once get the same number; the unique index keeps one
        if ((err as { code?: string }).code === 'P2002')
          throw new ConflictException('An attempt is already being graded.');
        throw err;
      });
    return attemptView(saved);
  }
}
