import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { LESSON_FILE_KINDS, LESSON_FILE_MAX_BYTES } from '@masaqy/contracts';
import type { z } from 'zod';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { issues } from '../catalog/catalog.schemas';
import { LESSON_STORAGE, sniffLessonFile, type LessonStorage } from './lesson-storage';
import { L, fileInfo, lessonView, moduleView, outlineInclude } from './lesson-view';
import { lessonSchema, moduleSchema, orderSchema, type LessonInput } from './lessons.schemas';

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new BadRequestException({ message: issues(r.error) });
  return r.data;
}

/** Course content authoring (ADR 0011): modules, lessons and private lesson files. */
@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(LESSON_STORAGE) private readonly storage: LessonStorage,
  ) {}

  // ---------- outline & modules ----------

  async outline(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { modules: outlineInclude(false) },
    });
    if (!course) throw new NotFoundException('Course not found.');
    return {
      course: { id: course.id, slug: course.slug, name: L(course.nameAr, course.nameEn) },
      modules: course.modules.map(moduleView),
    };
  }

  async createModule(courseId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const input = parse(moduleSchema, body);
    if (!(await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }))) {
      throw new NotFoundException('Course not found.');
    }
    const last = await this.prisma.courseModule.aggregate({
      where: { courseId },
      _max: { position: true },
    });
    const m = await this.prisma.courseModule.create({
      data: {
        courseId,
        titleAr: input.title.ar,
        titleEn: input.title.en,
        summaryAr: input.summary.ar,
        summaryEn: input.summary.en,
        position: (last._max.position ?? -1) + 1,
      },
      include: { lessons: true },
    });
    await this.audit.record(
      { action: 'lms.module_created', actorId, targetType: 'module', targetId: m.id },
      ctx,
    );
    return moduleView(m);
  }

  async updateModule(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const input = parse(moduleSchema, body);
    const res = await this.prisma.courseModule.updateMany({
      where: { id },
      data: {
        titleAr: input.title.ar,
        titleEn: input.title.en,
        summaryAr: input.summary.ar,
        summaryEn: input.summary.en,
      },
    });
    if (!res.count) throw new NotFoundException('Module not found.');
    await this.audit.record(
      { action: 'lms.module_updated', actorId, targetType: 'module', targetId: id },
      ctx,
    );
    const m = await this.prisma.courseModule.findUniqueOrThrow({
      where: { id },
      include: { lessons: true },
    });
    return moduleView(m);
  }

  /** Only an empty module can be deleted, so no lesson (and no child's progress) disappears by accident. */
  async deleteModule(id: string, actorId: string, ctx: RequestContext) {
    const res = await this.prisma.courseModule.deleteMany({ where: { id, lessons: { none: {} } } });
    if (!res.count) {
      if (await this.prisma.courseModule.findUnique({ where: { id }, select: { id: true } })) {
        throw new ConflictException('Move or delete this module’s lessons first.');
      }
      throw new NotFoundException('Module not found.');
    }
    await this.audit.record(
      { action: 'lms.module_deleted', actorId, targetType: 'module', targetId: id },
      ctx,
    );
  }

  /** Sets the order of all modules of a course; the list must be exactly the course's modules. */
  async orderModules(courseId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const { ids } = parse(orderSchema, body);
    const current = await this.prisma.courseModule.findMany({
      where: { courseId },
      select: { id: true },
    });
    this.assertSameSet(
      current.map((m) => m.id),
      ids,
    );
    await this.prisma.$transaction(
      ids.map((id, position) =>
        this.prisma.courseModule.update({ where: { id }, data: { position } }),
      ),
    );
    await this.audit.record(
      { action: 'lms.modules_ordered', actorId, targetType: 'course', targetId: courseId },
      ctx,
    );
    return this.outline(courseId);
  }

  async orderLessons(moduleId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const { ids } = parse(orderSchema, body);
    const m = await this.prisma.courseModule.findUnique({
      where: { id: moduleId },
      include: { lessons: { select: { id: true } } },
    });
    if (!m) throw new NotFoundException('Module not found.');
    this.assertSameSet(
      m.lessons.map((l) => l.id),
      ids,
    );
    await this.prisma.$transaction(
      ids.map((id, position) => this.prisma.lesson.update({ where: { id }, data: { position } })),
    );
    await this.audit.record(
      { action: 'lms.lessons_ordered', actorId, targetType: 'module', targetId: moduleId },
      ctx,
    );
    return this.outline(m.courseId);
  }

  private assertSameSet(current: string[], ids: string[]) {
    const set = new Set(current);
    if (ids.length !== set.size || !ids.every((id) => set.has(id))) {
      throw new BadRequestException('The order must list every item exactly once.');
    }
  }

  // ---------- lessons ----------

  private async assertFile(fileId: string | null) {
    if (
      fileId &&
      !(await this.prisma.lessonFile.findUnique({ where: { id: fileId }, select: { id: true } }))
    ) {
      throw new BadRequestException('The chosen file no longer exists.');
    }
  }

  /** A quiz lesson can be published only once it has questions. */
  private async assertQuizReady(i: LessonInput, lessonId?: string) {
    if (i.type !== 'QUIZ' || !i.published) return;
    const questions = lessonId
      ? await this.prisma.quizQuestion.count({ where: { quiz: { lessonId } } })
      : 0;
    if (!questions)
      throw new ConflictException('Add the quiz questions before publishing this lesson.');
  }

  private lessonData(i: LessonInput) {
    const media = i.type === 'VIDEO' || i.type === 'FILE';
    return {
      type: i.type,
      titleAr: i.title.ar,
      titleEn: i.title.en,
      bodyAr: i.body.ar,
      bodyEn: i.body.en,
      fileId: media ? i.fileId : null,
      liveUrl: i.type === 'LIVE' ? i.liveUrl : null,
      liveAt: i.type === 'LIVE' && i.liveAt ? new Date(i.liveAt) : null,
      durationMinutes: i.durationMinutes,
      published: i.published,
    };
  }

  async getLesson(id: string) {
    const l = await this.prisma.lesson.findUnique({
      where: { id },
      include: { file: true, module: true },
    });
    if (!l) throw new NotFoundException('Lesson not found.');
    return { ...lessonView(l), courseId: l.module.courseId };
  }

  async createLesson(moduleId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const input = parse(lessonSchema, body);
    if (
      !(await this.prisma.courseModule.findUnique({
        where: { id: moduleId },
        select: { id: true },
      }))
    ) {
      throw new NotFoundException('Module not found.');
    }
    await this.assertFile(input.fileId);
    await this.assertQuizReady(input);
    const last = await this.prisma.lesson.aggregate({
      where: { moduleId },
      _max: { position: true },
    });
    const l = await this.prisma.lesson.create({
      data: { ...this.lessonData(input), moduleId, position: (last._max.position ?? -1) + 1 },
    });
    await this.audit.record(
      { action: 'lms.lesson_created', actorId, targetType: 'lesson', targetId: l.id },
      ctx,
    );
    return this.getLesson(l.id);
  }

  async updateLesson(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const existing = await this.prisma.lesson.findUnique({
      where: { id },
      include: { module: true },
    });
    if (!existing) throw new NotFoundException('Lesson not found.');
    const input = parse(lessonSchema, body);
    await this.assertFile(input.fileId);
    await this.assertQuizReady(input, id);
    let moduleId = existing.moduleId;
    let position = existing.position;
    if (input.moduleId && input.moduleId !== existing.moduleId) {
      // a lesson may move only inside its course, because children's progress belongs to the course
      const target = await this.prisma.courseModule.findUnique({ where: { id: input.moduleId } });
      if (!target || target.courseId !== existing.module.courseId) {
        throw new BadRequestException('The lesson can only move to a module of the same course.');
      }
      const last = await this.prisma.lesson.aggregate({
        where: { moduleId: target.id },
        _max: { position: true },
      });
      moduleId = target.id;
      position = (last._max.position ?? -1) + 1;
    }
    await this.prisma.lesson.update({
      where: { id },
      data: { ...this.lessonData(input), moduleId, position },
    });
    await this.audit.record(
      {
        action: 'lms.lesson_updated',
        actorId,
        targetType: 'lesson',
        targetId: id,
        metadata: { type: input.type, published: input.published },
      },
      ctx,
    );
    return this.getLesson(id);
  }

  /** A lesson children have started is kept; it can be unpublished instead. */
  async deleteLesson(id: string, actorId: string, ctx: RequestContext) {
    const res = await this.prisma.lesson.deleteMany({ where: { id, progress: { none: {} } } });
    if (!res.count) {
      if (await this.prisma.lesson.findUnique({ where: { id }, select: { id: true } })) {
        throw new ConflictException(
          'Children have already opened this lesson. Unpublish it instead.',
        );
      }
      throw new NotFoundException('Lesson not found.');
    }
    await this.audit.record(
      { action: 'lms.lesson_deleted', actorId, targetType: 'lesson', targetId: id },
      ctx,
    );
  }

  // ---------- files ----------

  async upload(file: Express.Multer.File | undefined, actorId: string, ctx: RequestContext) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload.');
    if (file.size > LESSON_FILE_MAX_BYTES)
      throw new PayloadTooLargeException('The file is larger than 200 MB.');
    const mime = sniffLessonFile(file.buffer);
    if (!mime) throw new BadRequestException('Use PDF, PNG, JPEG, WebP, MP4, WebM or MP3.');
    // keep a readable name, but never trust it for anything else. Multer reads the multipart
    // file name as latin1, so Arabic names must be decoded back to UTF-8 first.
    const raw = Buffer.from(file.originalname || 'file', 'latin1').toString('utf8');
    const name = raw.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 150) || 'file';
    const id = randomUUID();
    const key = `lessons/${id}.${LESSON_FILE_KINDS[mime]}`;
    await this.storage.put(key, file.buffer, mime);
    const f = await this.prisma.lessonFile.create({
      data: { id, key, name, mime, size: file.size, uploadedBy: actorId },
    });
    await this.audit.record(
      {
        action: 'lms.file_uploaded',
        actorId,
        targetType: 'lesson_file',
        targetId: id,
        metadata: { mime, size: file.size },
      },
      ctx,
    );
    return fileInfo(f);
  }

  async files(take = 50) {
    const rows = await this.prisma.lessonFile.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(take, 100),
    });
    return rows.map(fileInfo);
  }

  async deleteFile(id: string, actorId: string, ctx: RequestContext) {
    const f = await this.prisma.lessonFile.findUnique({
      where: { id },
      include: { _count: { select: { lessons: true } } },
    });
    if (!f) throw new NotFoundException('File not found.');
    if (f._count.lessons) throw new ConflictException('A lesson uses this file.');
    await this.prisma.lessonFile.delete({ where: { id } });
    await this.storage.remove(f.key).catch(() => undefined); // a leftover object is harmless; the row is gone
    await this.audit.record(
      { action: 'lms.file_deleted', actorId, targetType: 'lesson_file', targetId: id },
      ctx,
    );
  }

  async openFile(id: string, range?: string) {
    const f = await this.prisma.lessonFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('File not found.');
    try {
      return { file: f, object: await this.storage.get(f.key, range) };
    } catch (err) {
      if ((err as { name?: string }).name === 'InvalidRange')
        throw new HttpException('Range not satisfiable.', 416);
      throw err;
    }
  }
}
