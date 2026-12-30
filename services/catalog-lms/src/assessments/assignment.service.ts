import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  SUBMISSION_FILE_KINDS,
  SUBMISSION_FILE_MAX_BYTES,
  type AccessTokenClaims,
  type SubmissionFileMime,
} from '@masaqy/contracts';
import type { z } from 'zod';
import type { Assignment, Submission, SubmissionFile } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { outboxEvent } from '@masaqy/nest-common';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { SUBMISSION_STORAGE, sniffLessonFile, type LessonStorage } from '../lessons/lesson-storage';
import { L } from '../lessons/lesson-view';
import { assignmentSchema, reviewSchema, submitSchema } from './assessments.schemas';

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new BadRequestException({ message: issues(r.error) });
  return r.data;
}

const fileView = (f: SubmissionFile) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size });

function assignmentView(a: Assignment) {
  return {
    id: a.id,
    cohortId: a.cohortId,
    title: L(a.titleAr, a.titleEn),
    instructions: L(a.instructionsAr, a.instructionsEn),
    dueAt: a.dueAt?.toISOString() ?? null,
    maxScore: a.maxScore,
    published: a.published,
  };
}

function submissionView(s: Submission & { files: SubmissionFile[] }) {
  return {
    id: s.id,
    status: s.status,
    text: s.text,
    files: s.files.map(fileView),
    late: s.late,
    submittedAt: s.submittedAt.toISOString(),
    score: s.score,
    feedback: s.feedback,
    reviewedAt: s.reviewedAt?.toISOString() ?? null,
  };
}

/**
 * Assignments and submissions (ADR 0013). Staff = an admin (lessons.manage) or the trainer of
 * the group (cohorts.teach + assigned). A child sees only the published assignments of their own
 * groups and only their own submission and files.
 */
@Injectable()
export class AssignmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(SUBMISSION_STORAGE) private readonly storage: LessonStorage,
  ) {}

  // ---------- who may act ----------

  /** Admin, or the trainer assigned to this group. Anyone else: 403. */
  private async assertStaff(me: AccessTokenClaims, cohortId: string) {
    const cohort = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      select: { id: true, trainerId: true },
    });
    if (!cohort) throw new NotFoundException('Cohort not found.');
    if (me.perms.includes('lessons.manage')) return cohort;
    if (me.perms.includes('cohorts.teach') && cohort.trainerId === me.sub) return cohort;
    throw new ForbiddenException('Only an admin or the trainer of this group can do this.');
  }

  private async assignmentFor(me: AccessTokenClaims, id: string) {
    const a = await this.prisma.assignment.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Assignment not found.');
    await this.assertStaff(me, a.cohortId);
    return a;
  }

  // ---------- staff ----------

  async list(me: AccessTokenClaims, cohortId: string) {
    await this.assertStaff(me, cohortId);
    const rows = await this.prisma.assignment.findMany({
      where: { cohortId },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      include: {
        _count: { select: { submissions: true } },
        submissions: { where: { status: 'SUBMITTED' }, select: { id: true } },
      },
    });
    return rows.map((a) => ({
      ...assignmentView(a),
      submissions: a._count.submissions,
      toReview: a.submissions.length,
    }));
  }

  async create(me: AccessTokenClaims, cohortId: string, body: unknown, ctx: RequestContext) {
    await this.assertStaff(me, cohortId);
    const i = parse(assignmentSchema, body);
    const a = await this.prisma.assignment.create({
      data: {
        cohortId,
        titleAr: i.title.ar,
        titleEn: i.title.en,
        instructionsAr: i.instructions.ar,
        instructionsEn: i.instructions.en,
        dueAt: i.dueAt ? new Date(i.dueAt) : null,
        maxScore: i.maxScore,
        published: i.published,
        createdBy: me.sub,
      },
    });
    await this.audit.record(
      {
        action: 'lms.assignment_created',
        actorId: me.sub,
        targetType: 'assignment',
        targetId: a.id,
      },
      ctx,
    );
    return assignmentView(a);
  }

  async get(me: AccessTokenClaims, id: string) {
    return assignmentView(await this.assignmentFor(me, id));
  }

  async update(me: AccessTokenClaims, id: string, body: unknown, ctx: RequestContext) {
    const existing = await this.assignmentFor(me, id);
    const i = parse(assignmentSchema, body);
    // reviewed scores stay valid: the maximum can't drop below a score already given
    const top = await this.prisma.submission.aggregate({
      where: { assignmentId: id },
      _max: { score: true },
    });
    if ((top._max.score ?? 0) > i.maxScore) {
      throw new ConflictException('A submission already has a higher score than this maximum.');
    }
    const a = await this.prisma.assignment.update({
      where: { id: existing.id },
      data: {
        titleAr: i.title.ar,
        titleEn: i.title.en,
        instructionsAr: i.instructions.ar,
        instructionsEn: i.instructions.en,
        dueAt: i.dueAt ? new Date(i.dueAt) : null,
        maxScore: i.maxScore,
        published: i.published,
      },
    });
    await this.audit.record(
      { action: 'lms.assignment_updated', actorId: me.sub, targetType: 'assignment', targetId: id },
      ctx,
    );
    return assignmentView(a);
  }

  /** Children's work is never thrown away: an assignment with submissions can only be unpublished. */
  async remove(me: AccessTokenClaims, id: string, ctx: RequestContext) {
    await this.assignmentFor(me, id);
    const res = await this.prisma.assignment.deleteMany({
      where: { id, submissions: { none: {} } },
    });
    if (!res.count)
      throw new ConflictException('Children have already submitted. Unpublish it instead.');
    await this.audit.record(
      { action: 'lms.assignment_deleted', actorId: me.sub, targetType: 'assignment', targetId: id },
      ctx,
    );
  }

  async submissions(me: AccessTokenClaims, id: string) {
    await this.assignmentFor(me, id);
    const rows = await this.prisma.submission.findMany({
      where: { assignmentId: id },
      include: { files: true, enrollment: { select: { id: true, childName: true } } },
      orderBy: [{ status: 'asc' }, { submittedAt: 'asc' }],
    });
    return rows.map((s) => ({
      ...submissionView(s),
      childName: s.enrollment.childName,
      enrollmentId: s.enrollment.id,
    }));
  }

  async review(me: AccessTokenClaims, submissionId: string, body: unknown, ctx: RequestContext) {
    const s = await this.prisma.submission.findUnique({
      where: { id: submissionId },
      include: {
        assignment: true,
        enrollment: { select: { parentId: true, childId: true, childName: true } },
      },
    });
    if (!s) throw new NotFoundException('Submission not found.');
    await this.assertStaff(me, s.assignment.cohortId);
    const i = parse(reviewSchema, body);
    if (i.score > s.assignment.maxScore)
      throw new BadRequestException(`score: at most ${s.assignment.maxScore}`);
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.submission.update({
        where: { id: submissionId },
        data: {
          status: 'REVIEWED',
          score: i.score,
          feedback: i.feedback,
          reviewedAt: new Date(),
          reviewerId: me.sub,
        },
        include: { files: true },
      });
      // the parent hears about the first review only, not about later corrections
      if (s.status !== 'REVIEWED')
        await tx.outboxEvent.create({
          data: outboxEvent('lms.submission.reviewed', {
            submissionId,
            childId: s.enrollment.childId,
            parentId: s.enrollment.parentId,
            childName: s.enrollment.childName,
            assignmentTitle: {
              ar: s.assignment.titleAr,
              en: s.assignment.titleEn || s.assignment.titleAr,
            },
          }),
        });
      return row;
    });
    await this.audit.record(
      {
        action: 'lms.submission_reviewed',
        actorId: me.sub,
        targetType: 'submission',
        targetId: submissionId,
        metadata: { score: i.score },
      },
      ctx,
    );
    return submissionView(updated);
  }

  /** Staff open a submitted file (images and PDF only). */
  async staffFile(me: AccessTokenClaims, fileId: string, range?: string) {
    const f = await this.prisma.submissionFile.findUnique({
      where: { id: fileId },
      include: { submission: { include: { assignment: true } } },
    });
    if (!f?.submission) throw new NotFoundException('File not found.');
    await this.assertStaff(me, f.submission.assignment.cohortId);
    return { file: f, object: await this.storage.get(f.key, range) };
  }

  // ---------- child ----------

  /** Active enrollments of the child, with their group. */
  private enrollments(childId: string) {
    return this.prisma.enrollment.findMany({
      where: { childId, status: { in: ['ACTIVE', 'COMPLETED'] }, cohort: { status: 'ACTIVE' } },
      include: { cohort: { include: { course: true } } },
    });
  }

  async childList(childId: string) {
    const enrollments = await this.enrollments(childId);
    const byCohort = new Map(enrollments.map((e) => [e.cohortId, e]));
    const rows = await this.prisma.assignment.findMany({
      where: { published: true, cohortId: { in: [...byCohort.keys()] } },
      include: {
        submissions: {
          where: { enrollmentId: { in: enrollments.map((e) => e.id) } },
          include: { files: true },
        },
      },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });
    return rows.map((a) => {
      const e = byCohort.get(a.cohortId)!;
      const { published: _p, cohortId: _c, ...view } = assignmentView(a);
      const mine = a.submissions[0];
      return {
        ...view,
        courseName: L(e.cohort.course.nameAr, e.cohort.course.nameEn),
        submission: mine ? submissionView(mine) : null,
      };
    });
  }

  /** The assignment and the enrollment it belongs to, or 404 when it is not this child's. */
  private async childAccess(childId: string, assignmentId: string) {
    const a = await this.prisma.assignment.findFirst({
      where: { id: assignmentId, published: true },
    });
    if (!a) throw new NotFoundException('Assignment not found.');
    const enrollment = (await this.enrollments(childId)).find((e) => e.cohortId === a.cohortId);
    if (!enrollment) throw new NotFoundException('Assignment not found.');
    return { a, enrollment };
  }

  async childGet(childId: string, assignmentId: string) {
    const { a, enrollment } = await this.childAccess(childId, assignmentId);
    const mine = await this.prisma.submission.findUnique({
      where: { assignmentId_enrollmentId: { assignmentId, enrollmentId: enrollment.id } },
      include: { files: true },
    });
    const { published: _p, cohortId: _c, ...view } = assignmentView(a);
    return {
      ...view,
      courseName: L(enrollment.cohort.course.nameAr, enrollment.cohort.course.nameEn),
      submission: mine ? submissionView(mine) : null,
    };
  }

  /** Sends (or replaces, until it is reviewed) the child's submission. */
  async submit(childId: string, assignmentId: string, body: unknown, ctx: RequestContext) {
    const { a, enrollment } = await this.childAccess(childId, assignmentId);
    if (enrollment.status !== 'ACTIVE') throw new ForbiddenException('This course is finished.');
    const i = parse(submitSchema, body);
    const key = { assignmentId_enrollmentId: { assignmentId, enrollmentId: enrollment.id } };
    const existing = await this.prisma.submission.findUnique({ where: key });
    if (existing?.status === 'REVIEWED')
      throw new ConflictException('Your work has been reviewed already.');

    // only the child's own files that are free or already on this submission
    const files = await this.prisma.submissionFile.findMany({ where: { id: { in: i.fileIds } } });
    const ok =
      files.length === new Set(i.fileIds).size &&
      files.every(
        (f) =>
          f.childId === childId && (f.submissionId === null || f.submissionId === existing?.id),
      );
    if (!ok) throw new BadRequestException('One of the files cannot be used.');

    const now = new Date();
    const late = Boolean(a.dueAt && now > a.dueAt);
    const id = await this.prisma.$transaction(async (tx) => {
      const s = existing
        ? await tx.submission.update({
            where: { id: existing.id },
            data: { text: i.text, submittedAt: now, late },
          })
        : await tx.submission.create({
            data: {
              assignmentId,
              enrollmentId: enrollment.id,
              text: i.text,
              late,
              submittedAt: now,
            },
          });
      await tx.submissionFile.updateMany({
        where: { submissionId: s.id, id: { notIn: i.fileIds } },
        data: { submissionId: null },
      });
      if (i.fileIds.length)
        await tx.submissionFile.updateMany({
          where: { id: { in: i.fileIds } },
          data: { submissionId: s.id },
        });
      return s.id;
    });
    await this.audit.record(
      {
        action: 'lms.submission_sent',
        actorId: childId,
        targetType: 'submission',
        targetId: id,
        metadata: { late },
      },
      ctx,
    );
    return this.childGet(childId, assignmentId);
  }

  async upload(childId: string, file: Express.Multer.File | undefined) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload.');
    if (file.size > SUBMISSION_FILE_MAX_BYTES)
      throw new PayloadTooLargeException('The file is larger than 10 MB.');
    const mime = sniffLessonFile(file.buffer);
    if (!mime || !(mime in SUBMISSION_FILE_KINDS))
      throw new BadRequestException('Use a photo (PNG, JPEG, WebP) or a PDF.');
    // a child cannot fill the storage: at most 30 unattached files at a time
    const loose = await this.prisma.submissionFile.count({
      where: { childId, submissionId: null },
    });
    if (loose >= 30)
      throw new ConflictException('Too many files waiting. Send or remove some first.');
    const raw = Buffer.from(file.originalname || 'file', 'latin1').toString('utf8');
    const name = raw.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 150) || 'file';
    const id = randomUUID();
    const key = `submissions/${childId}/${id}.${SUBMISSION_FILE_KINDS[mime as SubmissionFileMime]}`;
    await this.storage.put(key, file.buffer, mime);
    const f = await this.prisma.submissionFile.create({
      data: { id, key, name, mime, size: file.size, childId },
    });
    return fileView(f);
  }

  async childFile(childId: string, fileId: string, range?: string) {
    const f = await this.prisma.submissionFile.findFirst({ where: { id: fileId, childId } });
    if (!f) throw new NotFoundException('File not found.');
    return { file: f, object: await this.storage.get(f.key, range) };
  }
}
