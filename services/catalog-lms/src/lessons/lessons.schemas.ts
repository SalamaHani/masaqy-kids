import { AUTHORABLE_LESSON_TYPES, isAllowedLiveUrl } from '@masaqy/contracts';
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const uuid = z.string().uuid();

export const moduleSchema = z
  .object({
    title: z.object({ ar: text(150).min(1, 'Arabic title is required'), en: text(150) }).strict(),
    summary: z
      .object({ ar: text(600), en: text(600) })
      .strict()
      .default({ ar: '', en: '' }),
  })
  .strict();

export const orderSchema = z
  .object({ ids: z.array(uuid).min(1).max(200) })
  .strict()
  .refine((v) => new Set(v.ids).size === v.ids.length, 'ids must not repeat');

export const lessonSchema = z
  .object({
    /** moves the lesson to another module of the same course (edits only) */
    moduleId: uuid.optional(),
    type: z.enum(AUTHORABLE_LESSON_TYPES, {
      errorMap: () => ({
        message:
          'type must be VIDEO, TEXT, FILE or LIVE (quizzes come in Step 13, activities in Step 18)',
      }),
    }),
    title: z.object({ ar: text(150).min(1, 'Arabic title is required'), en: text(150) }).strict(),
    body: z
      .object({ ar: text(20000), en: text(20000) })
      .strict()
      .default({ ar: '', en: '' }),
    fileId: uuid.nullable().default(null),
    liveUrl: text(500).nullable().default(null),
    liveAt: z.string().datetime({ offset: true }).nullable().default(null),
    durationMinutes: z.number().int().min(1).max(600).nullable().default(null),
    published: z.boolean().default(false),
  })
  .strict()
  .superRefine((v, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (v.type === 'VIDEO' || v.type === 'FILE')
      need(!!v.fileId, 'fileId', 'choose or upload a file');
    if (v.type === 'TEXT') need(v.body.ar.length > 0, 'body', 'the Arabic lesson text is required');
    if (v.type === 'LIVE') {
      need(
        !!v.liveUrl && isAllowedLiveUrl(v.liveUrl),
        'liveUrl',
        'use an https link on Zoom, Google Meet or Microsoft Teams',
      );
    }
    if (v.type !== 'LIVE') {
      need(!v.liveUrl && !v.liveAt, 'liveUrl', 'only live lessons have a meeting link');
    }
  });

export const enrollSchema = z
  .object({ childId: uuid, parentId: uuid, childName: text(80).min(1) })
  .strict();

export type ModuleInput = z.infer<typeof moduleSchema>;
export type LessonInput = z.infer<typeof lessonSchema>;
