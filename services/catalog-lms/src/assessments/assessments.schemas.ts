import { QUESTION_KINDS } from '@masaqy/contracts';
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const loc = (max: number) =>
  z.object({ ar: text(max).min(1, 'Arabic text is required'), en: text(max) }).strict();
const optionalLoc = (max: number) => z.object({ ar: text(max), en: text(max) }).strict();
const uuid = z.string().uuid();
const instant = z.string().datetime({ offset: true });

const base = {
  prompt: loc(500),
  imageFileId: uuid.nullable().default(null),
  points: z.number().int().min(1).max(10).default(1),
};

/**
 * The authoring shape: correct answers are given by position (index into the list), which is
 * what an editor naturally holds. The service turns them into random ids before storing, so the
 * ids a child sees never hint at the answer.
 */
const choices = z
  .array(z.object({ text: loc(200) }).strict())
  .min(2)
  .max(6);

export const questionSchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...base,
      kind: z.literal('SINGLE'),
      options: choices,
      correct: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('MULTIPLE'),
      options: choices,
      correct: z.array(z.number().int().min(0)).min(1).max(6),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('MATCHING'),
      pairs: z
        .array(z.object({ left: loc(150), right: loc(150) }).strict())
        .min(2)
        .max(6),
    })
    .strict(),
  z.object({ ...base, kind: z.literal('ORDERING'), items: choices }).strict(),
  z
    .object({
      ...base,
      kind: z.literal('SHORT'),
      accepted: z.array(text(100).min(1)).min(1).max(10),
    })
    .strict(),
]);

export const quizSchema = z
  .object({
    passPercent: z.number().int().min(0).max(100).default(60),
    maxAttempts: z.number().int().min(1).max(20).nullable().default(null),
    questions: z.array(questionSchema).max(50),
  })
  .strict()
  .superRefine((q, ctx) => {
    q.questions.forEach((question, i) => {
      const bad = (message: string) =>
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'correct'], message });
      if (question.kind === 'SINGLE' && question.correct >= question.options.length)
        bad('the correct choice does not exist');
      if (question.kind === 'MULTIPLE') {
        if (question.correct.some((c) => c >= question.options.length))
          bad('a correct choice does not exist');
        if (new Set(question.correct).size !== question.correct.length)
          bad('a choice is listed twice');
      }
    });
  });

/** A child's answers, keyed by question id. Shapes are checked; sizes are bounded. */
const answerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('SINGLE'), optionId: z.string().max(20).nullable() }).strict(),
  z.object({ kind: z.literal('MULTIPLE'), optionIds: z.array(z.string().max(20)).max(6) }).strict(),
  z
    .object({
      kind: z.literal('MATCHING'),
      matches: z.record(z.string().max(20), z.string().max(20)),
    })
    .strict(),
  z.object({ kind: z.literal('ORDERING'), order: z.array(z.string().max(20)).max(6) }).strict(),
  z.object({ kind: z.literal('SHORT'), text: z.string().max(200) }).strict(),
]);
export const attemptSchema = z
  .object({
    answers: z
      .record(uuid, answerSchema)
      .refine((a) => Object.keys(a).length <= 50, 'too many answers'),
  })
  .strict();

export const assignmentSchema = z
  .object({
    title: loc(150),
    instructions: optionalLoc(6000).default({ ar: '', en: '' }),
    dueAt: instant.nullable().default(null),
    maxScore: z.number().int().min(1).max(100).default(10),
    published: z.boolean().default(false),
  })
  .strict();

export const submitSchema = z
  .object({
    text: text(6000).default(''),
    fileIds: z.array(uuid).max(3).default([]),
  })
  .strict()
  .refine((v) => v.text.length > 0 || v.fileIds.length > 0, 'write something or attach a file');

export const reviewSchema = z
  .object({ score: z.number().int().min(0).max(100), feedback: text(3000).default('') })
  .strict();

export type QuizInput = z.infer<typeof quizSchema>;
export type QuestionInput = z.infer<typeof questionSchema>;
export { QUESTION_KINDS };
