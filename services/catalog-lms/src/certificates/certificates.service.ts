import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CERTIFICATE_CODE,
  maskName,
  normalizeAnswer,
  type AccessTokenClaims,
  type CertificateVerification,
  type CertificateView,
} from '@masaqy/contracts';
import { outboxEvent } from '@masaqy/nest-common';
import { z } from 'zod';
import { Prisma, type Certificate } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { LMS_CONFIG, type LmsConfig } from '../config';
import { IDENTITY_CLIENT, type IdentityClient } from '../identity-client';
import { L } from '../lessons/lesson-view';
import { renderCertificatePdf } from './certificate-pdf';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => {
  const pick = () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `MK-${Array.from({ length: 4 }, pick).join('')}-${Array.from({ length: 4 }, pick).join('')}`;
};

const IN_GROUP = { status: { in: ['ACTIVE' as const, 'COMPLETED' as const] } };

const issueSchema = z
  .object({ enrollmentIds: z.array(z.string().uuid()).min(1).max(200) })
  .strict();
const revokeSchema = z.object({ reason: z.string().trim().min(3).max(300) }).strict();

export function certificateView(c: Certificate): CertificateView {
  return {
    id: c.id,
    childId: c.childId,
    code: c.code,
    childName: c.childName,
    courseName: L(c.courseNameAr, c.courseNameEn),
    programName: L(c.programNameAr, c.programNameEn),
    hours: c.hours,
    completedAt: c.completedAt.toISOString(),
    issuedAt: c.issuedAt.toISOString(),
    revoked: c.revokedAt !== null,
  };
}

export type IssueResult = {
  issued: CertificateView[];
  skipped: { enrollmentId: string; reason: 'NOT_ELIGIBLE' | 'ALREADY_ISSUED' | 'NOT_IN_GROUP' }[];
};

/**
 * Course certificates (ADR 0015). Issued by the group's trainer or an admin once a child has
 * completed every published lesson; the printed name is the one the parent chose in identity.
 * The PDF is rendered from the stored snapshot whenever it is downloaded.
 */
@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(IDENTITY_CLIENT) private readonly identity: IdentityClient,
    @Inject(LMS_CONFIG) private readonly config: LmsConfig,
  ) {}

  private async cohortForStaff(me: AccessTokenClaims, cohortId: string) {
    const c = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      include: { course: { include: { program: true } } },
    });
    if (!c) throw new NotFoundException('Cohort not found.');
    if (c.trainerId === me.sub || me.perms.includes('catalog.manage')) return c;
    throw new ForbiddenException('This is not one of your groups.');
  }

  /** Completed lessons per enrollment, against the course's published lessons. */
  async completion(courseId: string, enrollmentIds: string[]) {
    const lessons = await this.prisma.lesson.findMany({
      where: { published: true, module: { courseId } },
      select: { id: true },
    });
    const ids = lessons.map((l) => l.id);
    const progress = await this.prisma.lessonProgress.findMany({
      where: { enrollmentId: { in: enrollmentIds }, lessonId: { in: ids }, status: 'COMPLETED' },
      select: { enrollmentId: true, completedAt: true },
    });
    const by = new Map<string, { done: number; last: Date | null }>();
    for (const p of progress) {
      const e = by.get(p.enrollmentId) ?? { done: 0, last: null };
      e.done++;
      if (p.completedAt && (!e.last || p.completedAt > e.last)) e.last = p.completedAt;
      by.set(p.enrollmentId, e);
    }
    return { total: ids.length, by };
  }

  async issue(
    me: AccessTokenClaims,
    cohortId: string,
    body: unknown,
    ctx: RequestContext,
  ): Promise<IssueResult> {
    const cohort = await this.cohortForStaff(me, cohortId);
    const r = issueSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const wanted = [...new Set(r.data.enrollmentIds)];

    const enrollments = await this.prisma.enrollment.findMany({
      where: { id: { in: wanted }, cohortId, ...IN_GROUP },
      select: {
        id: true,
        childId: true,
        parentId: true,
        childName: true,
        certificate: { select: { id: true } },
      },
    });
    const result: IssueResult = { issued: [], skipped: [] };
    const found = new Set(enrollments.map((e) => e.id));
    for (const id of wanted)
      if (!found.has(id)) result.skipped.push({ enrollmentId: id, reason: 'NOT_IN_GROUP' });

    const { total, by } = await this.completion(
      cohort.courseId,
      enrollments.map((e) => e.id),
    );
    const ready = enrollments.filter((e) => {
      if (e.certificate) {
        result.skipped.push({ enrollmentId: e.id, reason: 'ALREADY_ISSUED' });
        return false;
      }
      if (!total || (by.get(e.id)?.done ?? 0) < total) {
        result.skipped.push({ enrollmentId: e.id, reason: 'NOT_ELIGIBLE' });
        return false;
      }
      return true;
    });
    if (!ready.length) return result;

    // the printed name is the parent's choice, read from identity at the moment of issue
    const children = await this.identity.lookup(ready.map((e) => e.childId));
    const minutes = await this.prisma.cohortSession.aggregate({
      where: { cohortId },
      _sum: { minutes: true },
    });
    const hours = Math.round((minutes._sum.minutes ?? 0) / 60);

    for (const e of ready) {
      const child = children.get(e.childId);
      if (!child) {
        result.skipped.push({ enrollmentId: e.id, reason: 'NOT_IN_GROUP' });
        continue;
      }
      // a code collision is astronomically rare; try again with a fresh code
      for (let attempt = 0; ; attempt++) {
        try {
          const cert = await this.prisma.$transaction(async (tx) => {
            const created = await tx.certificate.create({
              data: {
                enrollmentId: e.id,
                code: newCode(),
                childId: e.childId,
                parentId: e.parentId,
                childName: child.certificateName.slice(0, 80),
                courseNameAr: cohort.course.nameAr,
                courseNameEn: cohort.course.nameEn,
                programNameAr: cohort.course.program.nameAr,
                programNameEn: cohort.course.program.nameEn,
                hours,
                completedAt: by.get(e.id)?.last ?? new Date(),
                issuedBy: me.sub,
              },
            });
            await tx.enrollment.update({ where: { id: e.id }, data: { status: 'COMPLETED' } });
            await tx.outboxEvent.create({
              data: outboxEvent('lms.certificate.issued', {
                certificateId: created.id,
                childId: e.childId,
                parentId: e.parentId,
                childName: e.childName,
                courseName: { ar: cohort.course.nameAr, en: cohort.course.nameEn },
                code: created.code,
              }),
            });
            return created;
          });
          result.issued.push(certificateView(cert));
          break;
        } catch (err) {
          const unique =
            err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
          const onCode = unique && JSON.stringify(err.meta ?? {}).includes('code');
          if (onCode && attempt < 3) continue;
          if (unique) {
            result.skipped.push({ enrollmentId: e.id, reason: 'ALREADY_ISSUED' });
            break;
          }
          throw err;
        }
      }
    }
    if (result.issued.length)
      await this.audit.record(
        {
          action: 'certificate.issued',
          actorId: me.sub,
          targetType: 'cohort',
          targetId: cohortId,
          metadata: { codes: result.issued.map((c) => c.code) },
        },
        ctx,
      );
    return result;
  }

  async revoke(me: AccessTokenClaims, id: string, body: unknown, ctx: RequestContext) {
    const r = revokeSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const res = await this.prisma.certificate.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: r.data.reason },
    });
    if (!res.count) {
      if (!(await this.prisma.certificate.findUnique({ where: { id } })))
        throw new NotFoundException('Certificate not found.');
    } else {
      await this.audit.record(
        {
          action: 'certificate.revoked',
          actorId: me.sub,
          targetType: 'certificate',
          targetId: id,
          metadata: { reason: r.data.reason },
        },
        ctx,
      );
    }
    return certificateView((await this.prisma.certificate.findUnique({ where: { id } }))!);
  }

  async adminList(q: { code?: unknown }) {
    const code = typeof q.code === 'string' ? q.code.trim().toUpperCase() : '';
    const rows = await this.prisma.certificate.findMany({
      where: code ? { code: { contains: code } } : {},
      orderBy: { issuedAt: 'desc' },
      take: 50,
    });
    return rows.map((c) => ({ ...certificateView(c), revokeReason: c.revokeReason }));
  }

  forParent(parentId: string) {
    return this.prisma.certificate
      .findMany({ where: { parentId }, orderBy: { issuedAt: 'desc' } })
      .then((rows) => rows.map(certificateView));
  }

  forChild(childId: string) {
    return this.prisma.certificate
      .findMany({ where: { childId, revokedAt: null }, orderBy: { issuedAt: 'desc' } })
      .then((rows) => rows.map(certificateView));
  }

  /** The PDF for its owner (parent or child) or the group's staff. A revoked certificate is gone. */
  async pdf(
    who: { parentId?: string; childId?: string; staff?: AccessTokenClaims },
    id: string,
  ): Promise<{ code: string; pdf: Buffer }> {
    const c = await this.prisma.certificate.findUnique({
      where: { id },
      include: { enrollment: { select: { cohortId: true } } },
    });
    if (!c) throw new NotFoundException('Certificate not found.');
    const owner =
      (who.parentId && c.parentId === who.parentId) || (who.childId && c.childId === who.childId);
    if (!owner) {
      if (!who.staff) throw new NotFoundException('Certificate not found.');
      await this.cohortForStaff(who.staff, c.enrollment.cohortId);
    }
    if (c.revokedAt) throw new GoneException('This certificate has been revoked.');
    const pdf = await renderCertificatePdf({
      code: c.code,
      childName: c.childName,
      courseNameAr: c.courseNameAr,
      courseNameEn: c.courseNameEn,
      programNameAr: c.programNameAr,
      programNameEn: c.programNameEn,
      hours: c.hours,
      completedAt: c.completedAt,
      verifyUrl: `${this.config.PUBLIC_WEB_URL}/ar/verify/${c.code}`,
    });
    return { code: c.code, pdf };
  }

  /** Public check by code. The name is masked; a verifier may test the name they were given. */
  async verify(rawCode: string, name?: unknown): Promise<CertificateVerification> {
    const code = rawCode.trim().toUpperCase();
    if (!CERTIFICATE_CODE.test(code)) throw new NotFoundException('Certificate not found.');
    const c = await this.prisma.certificate.findUnique({ where: { code } });
    if (!c) throw new NotFoundException('Certificate not found.');
    const given = typeof name === 'string' ? name.slice(0, 120) : '';
    return {
      code: c.code,
      valid: c.revokedAt === null,
      maskedName: maskName(c.childName),
      courseName: L(c.courseNameAr, c.courseNameEn),
      programName: L(c.programNameAr, c.programNameEn),
      hours: c.hours,
      completedAt: c.completedAt.toISOString(),
      ...(given.trim()
        ? { nameMatches: normalizeAnswer(given) === normalizeAnswer(c.childName) }
        : {}),
    };
  }
}
