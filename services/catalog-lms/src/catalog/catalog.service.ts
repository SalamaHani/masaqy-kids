import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parseAgeBand, type Localized } from '@masaqy/contracts';
import { Prisma, type Cohort, type Course, type Program } from '../../generated/prisma';
import { courseAvailability, publicCohort, publicCohortWhere } from './cohort-view';
import { availabilityFilter } from './cohort.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import {
  createCourseSchema,
  createProgramSchema,
  issues,
  listQuerySchema,
  type CourseInput,
  type ListQuery,
  type ProgramInput,
} from './catalog.schemas';

const NEW_DAYS = 30;
const L = (ar: string, en: string): Localized => ({ ar, en });
const json = (v: unknown) => v as Prisma.InputJsonValue;

function isNew(publishedAt: Date | null): boolean {
  return !!publishedAt && Date.now() - publishedAt.getTime() < NEW_DAYS * 86_400_000;
}

function programCard(p: Program) {
  return {
    id: p.id,
    slug: p.slug,
    field: p.field,
    level: p.level,
    ageMin: p.ageMin,
    ageMax: p.ageMax,
    name: L(p.nameAr, p.nameEn),
    summary: L(p.summaryAr, p.summaryEn),
    imageId: p.imageId,
    featured: p.featured,
    isNew: isNew(p.publishedAt),
  };
}

function programView(p: Program) {
  return {
    ...programCard(p),
    description: L(p.descriptionAr, p.descriptionEn),
    pathway: p.pathway,
    projects: p.projects,
    modules: p.modules,
    tools: p.tools,
    method: L(p.methodAr, p.methodEn),
    requirements: L(p.requirementsAr, p.requirementsEn),
    totalHours: p.totalHours,
    published: p.published,
    position: p.position,
  };
}

type CourseWithProgram = Course & { program: Program; cohorts?: Cohort[] };

/** Public cohorts of each course, for the availability badge on cards. */
const cardCohorts = () => ({ where: publicCohortWhere(), orderBy: { startsAt: 'asc' as const } });

function courseCard(c: CourseWithProgram) {
  return {
    id: c.id,
    slug: c.slug,
    program: {
      id: c.program.id,
      slug: c.program.slug,
      name: L(c.program.nameAr, c.program.nameEn),
      field: c.program.field,
    },
    level: c.level,
    ageMin: c.ageMin,
    ageMax: c.ageMax,
    name: L(c.nameAr, c.nameEn),
    summary: L(c.summaryAr, c.summaryEn),
    sessionsCount: c.sessionsCount,
    sessionMinutes: c.sessionMinutes,
    durationWeeks: c.durationWeeks,
    deliveryMode: c.deliveryMode,
    priceHalalas: c.priceHalalas,
    imageId: c.imageId,
    featured: c.featured,
    ...courseAvailability(c.cohorts),
  };
}

function courseView(c: CourseWithProgram) {
  return {
    ...courseCard(c),
    description: L(c.descriptionAr, c.descriptionEn),
    objectives: c.objectives,
    skills: c.skills,
    prerequisites: L(c.prerequisitesAr, c.prerequisitesEn),
    cancellationPolicy: L(c.cancellationPolicyAr, c.cancellationPolicyEn),
    published: c.published,
    position: c.position,
  };
}

function programData(i: ProgramInput) {
  return {
    slug: i.slug,
    field: i.field,
    level: i.level,
    ageMin: i.ageMin,
    ageMax: i.ageMax,
    nameAr: i.name.ar,
    nameEn: i.name.en,
    summaryAr: i.summary.ar,
    summaryEn: i.summary.en,
    descriptionAr: i.description.ar,
    descriptionEn: i.description.en,
    pathway: json(i.pathway),
    projects: json(i.projects),
    modules: json(i.modules),
    tools: i.tools,
    methodAr: i.method.ar,
    methodEn: i.method.en,
    requirementsAr: i.requirements.ar,
    requirementsEn: i.requirements.en,
    totalHours: i.totalHours,
    imageId: i.imageId,
    featured: i.featured,
    published: i.published,
    position: i.position,
  };
}

function courseData(i: CourseInput) {
  return {
    slug: i.slug,
    programId: i.programId,
    level: i.level,
    ageMin: i.ageMin,
    ageMax: i.ageMax,
    nameAr: i.name.ar,
    nameEn: i.name.en,
    summaryAr: i.summary.ar,
    summaryEn: i.summary.en,
    descriptionAr: i.description.ar,
    descriptionEn: i.description.en,
    objectives: json(i.objectives),
    skills: json(i.skills),
    prerequisitesAr: i.prerequisites.ar,
    prerequisitesEn: i.prerequisites.en,
    sessionsCount: i.sessionsCount,
    sessionMinutes: i.sessionMinutes,
    durationWeeks: i.durationWeeks,
    deliveryMode: i.deliveryMode,
    priceHalalas: i.priceHalalas,
    cancellationPolicyAr: i.cancellationPolicy.ar,
    cancellationPolicyEn: i.cancellationPolicy.en,
    imageId: i.imageId,
    featured: i.featured,
    published: i.published,
    position: i.position,
  };
}

/** Age-band overlap: the item's [ageMin, ageMax] intersects the requested band. */
function ageWhere(band?: string) {
  const range = band ? parseAgeBand(band) : null;
  return range ? { ageMin: { lte: range.ageMax }, ageMax: { gte: range.ageMin } } : {};
}

function searchWhere(q?: string) {
  if (!q) return {};
  return {
    OR: [
      { nameAr: { contains: q, mode: 'insensitive' as const } },
      { nameEn: { contains: q, mode: 'insensitive' as const } },
      { summaryAr: { contains: q, mode: 'insensitive' as const } },
      { summaryEn: { contains: q, mode: 'insensitive' as const } },
    ],
  };
}

function sortOf(sort: ListQuery['sort'], lang: 'ar' | 'en' = 'ar') {
  if (sort === 'name') return [{ [lang === 'en' ? 'nameEn' : 'nameAr']: 'asc' as const }];
  if (sort === 'newest') return [{ publishedAt: 'desc' as const }, { createdAt: 'desc' as const }];
  return [
    { featured: 'desc' as const },
    { position: 'asc' as const },
    { createdAt: 'asc' as const },
  ];
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private parse<T>(
    schema: {
      safeParse: (
        v: unknown,
      ) => { success: true; data: T } | { success: false; error: import('zod').ZodError };
    },
    body: unknown,
  ): T {
    const r = schema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    return r.data;
  }

  private async assertImage(imageId: string | null) {
    if (
      imageId &&
      !(await this.prisma.mediaAsset.findUnique({ where: { id: imageId }, select: { id: true } }))
    ) {
      throw new BadRequestException('The chosen image no longer exists.');
    }
  }

  // ---------- public ----------

  async publicPrograms(rawQuery: unknown, lang: 'ar' | 'en' = 'ar') {
    const q = listQuerySchema.parse(rawQuery ?? {});
    const rows = await this.prisma.program.findMany({
      where: {
        published: true,
        field: q.field,
        level: q.level,
        ...ageWhere(q.age),
        ...searchWhere(q.q),
      },
      orderBy: sortOf(q.sort, lang),
      take: 100,
    });
    return rows.map(programCard);
  }

  async publicProgram(slug: string) {
    const p = await this.prisma.program.findFirst({
      where: { slug, published: true },
      include: {
        courses: {
          where: { published: true },
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          include: { cohorts: cardCohorts() },
        },
      },
    });
    if (!p) throw new NotFoundException('Program not found.');
    return { ...programView(p), courses: p.courses.map((c) => courseCard({ ...c, program: p })) };
  }

  async publicCourses(rawQuery: unknown, lang: 'ar' | 'en' = 'ar') {
    const q = listQuerySchema.parse(rawQuery ?? {});
    const availability = availabilityFilter.parse(
      (rawQuery as Record<string, unknown> | null)?.availability,
    );
    const rows = await this.prisma.course.findMany({
      where: {
        published: true,
        program: { published: true, field: q.field, ...(q.program ? { slug: q.program } : {}) },
        level: q.level,
        deliveryMode: q.mode,
        ...ageWhere(q.age),
        ...searchWhere(q.q),
      },
      include: { program: true, cohorts: cardCohorts() },
      orderBy: sortOf(q.sort, lang),
      take: 100,
    });
    const cards = rows.map(courseCard);
    return availability ? cards.filter((c) => c.availability === availability) : cards;
  }

  async publicCourse(slug: string) {
    const c = await this.prisma.course.findFirst({
      where: { slug, published: true, program: { published: true } },
      include: {
        program: true,
        cohorts: {
          where: publicCohortWhere(),
          orderBy: { startsAt: 'asc' },
          include: { _count: { select: { sessions: true } } },
        },
      },
    });
    if (!c) throw new NotFoundException('Course not found.');
    const now = new Date();
    return {
      ...courseView(c),
      cohorts: c.cohorts.map((h) => publicCohort(h, h._count.sessions, now)),
    };
  }

  /** One public group with its course and session dates: the checkout page (Step 16). */
  async publicCohortDetail(id: string) {
    const h = await this.prisma.cohort.findFirst({
      where: { id, ...publicCohortWhere(), course: { published: true, program: { published: true } } },
      include: {
        course: { include: { program: true } },
        sessions: { orderBy: { index: 'asc' }, select: { startsAt: true, minutes: true } },
      },
    });
    if (!h) throw new NotFoundException('Group not found.');
    return {
      course: courseView(h.course),
      cohort: publicCohort(h, h.sessions.length),
      sessions: h.sessions.map((s) => ({ startsAt: s.startsAt.toISOString(), minutes: s.minutes })),
    };
  }

  // ---------- admin: programs ----------

  async adminPrograms() {
    const rows = await this.prisma.program.findMany({
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { courses: true } } },
    });
    return rows.map((p) => ({
      ...programCard(p),
      published: p.published,
      courseCount: p._count.courses,
    }));
  }

  async adminProgram(id: string) {
    const p = await this.prisma.program.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Program not found.');
    return programView(p);
  }

  async createProgram(body: unknown, actorId: string, ctx: RequestContext) {
    const input = this.parse(createProgramSchema, body);
    await this.assertImage(input.imageId);
    try {
      const p = await this.prisma.program.create({
        data: { ...programData(input), publishedAt: input.published ? new Date() : null },
      });
      await this.audit.record(
        { action: 'catalog.program_created', actorId, targetType: 'program', targetId: p.id },
        ctx,
      );
      return programView(p);
    } catch (err) {
      if (isUniqueViolation(err))
        throw new ConflictException('Another program already uses this address (slug).');
      throw err;
    }
  }

  async updateProgram(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const existing = await this.prisma.program.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Program not found.');
    const input = this.parse(createProgramSchema, body);
    await this.assertImage(input.imageId);
    try {
      const p = await this.prisma.program.update({
        where: { id },
        data: {
          ...programData(input),
          // "new" counts from the first time it went public
          publishedAt: input.published
            ? (existing.publishedAt ?? new Date())
            : existing.publishedAt,
        },
      });
      await this.audit.record(
        { action: 'catalog.program_updated', actorId, targetType: 'program', targetId: id },
        ctx,
      );
      return programView(p);
    } catch (err) {
      if (isUniqueViolation(err))
        throw new ConflictException('Another program already uses this address (slug).');
      throw err;
    }
  }

  async deleteProgram(id: string, actorId: string, ctx: RequestContext) {
    const p = await this.prisma.program.findUnique({
      where: { id },
      include: { _count: { select: { courses: true } } },
    });
    if (!p) throw new NotFoundException('Program not found.');
    if (p._count.courses > 0)
      throw new ConflictException('Delete or move this program’s courses first.');
    await this.prisma.program.delete({ where: { id } });
    await this.audit.record(
      { action: 'catalog.program_deleted', actorId, targetType: 'program', targetId: id },
      ctx,
    );
  }

  // ---------- admin: courses ----------

  async adminCourses(programId?: string) {
    const rows = await this.prisma.course.findMany({
      where: programId ? { programId } : {},
      include: { program: true },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((c) => ({ ...courseCard(c), published: c.published }));
  }

  async adminCourse(id: string) {
    const c = await this.prisma.course.findUnique({ where: { id }, include: { program: true } });
    if (!c) throw new NotFoundException('Course not found.');
    return courseView(c);
  }

  private async assertProgram(programId: string) {
    if (
      !(await this.prisma.program.findUnique({ where: { id: programId }, select: { id: true } }))
    ) {
      throw new BadRequestException('The chosen program does not exist.');
    }
  }

  async createCourse(body: unknown, actorId: string, ctx: RequestContext) {
    const input = this.parse(createCourseSchema, body);
    await this.assertProgram(input.programId);
    await this.assertImage(input.imageId);
    try {
      const c = await this.prisma.course.create({
        data: { ...courseData(input), publishedAt: input.published ? new Date() : null },
        include: { program: true },
      });
      await this.audit.record(
        { action: 'catalog.course_created', actorId, targetType: 'course', targetId: c.id },
        ctx,
      );
      return courseView(c);
    } catch (err) {
      if (isUniqueViolation(err))
        throw new ConflictException('Another course already uses this address (slug).');
      throw err;
    }
  }

  async updateCourse(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found.');
    const input = this.parse(createCourseSchema, body);
    await this.assertProgram(input.programId);
    await this.assertImage(input.imageId);
    try {
      const c = await this.prisma.course.update({
        where: { id },
        data: {
          ...courseData(input),
          publishedAt: input.published
            ? (existing.publishedAt ?? new Date())
            : existing.publishedAt,
        },
        include: { program: true },
      });
      await this.audit.record(
        {
          action: 'catalog.course_updated',
          actorId,
          targetType: 'course',
          targetId: id,
          metadata: { priceHalalas: input.priceHalalas },
        },
        ctx,
      );
      return courseView(c);
    } catch (err) {
      if (isUniqueViolation(err))
        throw new ConflictException('Another course already uses this address (slug).');
      throw err;
    }
  }

  /** A course with cohorts cannot be deleted (the FK is RESTRICT too). */
  async deleteCourse(id: string, actorId: string, ctx: RequestContext) {
    const c = await this.prisma.course.findUnique({
      where: { id },
      select: { _count: { select: { cohorts: true } } },
    });
    if (!c) throw new NotFoundException('Course not found.');
    if (c._count.cohorts > 0)
      throw new ConflictException('Delete or keep this course’s cohorts first.');
    await this.prisma.course.delete({ where: { id } });
    await this.audit.record(
      { action: 'catalog.course_deleted', actorId, targetType: 'course', targetId: id },
      ctx,
    );
  }
}
