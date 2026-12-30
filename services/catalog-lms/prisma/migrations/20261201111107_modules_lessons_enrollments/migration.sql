-- CreateEnum
CREATE TYPE "LessonType" AS ENUM ('VIDEO', 'TEXT', 'FILE', 'LIVE', 'QUIZ', 'ACTIVITY');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EnrollmentSource" AS ENUM ('MANUAL', 'PAYMENT');

-- CreateEnum
CREATE TYPE "ProgressStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "CourseModule" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "titleAr" VARCHAR(150) NOT NULL,
    "titleEn" VARCHAR(150) NOT NULL DEFAULT '',
    "summaryAr" VARCHAR(600) NOT NULL DEFAULT '',
    "summaryEn" VARCHAR(600) NOT NULL DEFAULT '',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CourseModule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lesson" (
    "id" UUID NOT NULL,
    "moduleId" UUID NOT NULL,
    "type" "LessonType" NOT NULL,
    "titleAr" VARCHAR(150) NOT NULL,
    "titleEn" VARCHAR(150) NOT NULL DEFAULT '',
    "bodyAr" VARCHAR(20000) NOT NULL DEFAULT '',
    "bodyEn" VARCHAR(20000) NOT NULL DEFAULT '',
    "fileId" UUID,
    "liveUrl" VARCHAR(500),
    "liveAt" TIMESTAMPTZ(3),
    "durationMinutes" SMALLINT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Lesson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonFile" (
    "id" UUID NOT NULL,
    "key" VARCHAR(200) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(60) NOT NULL,
    "size" INTEGER NOT NULL,
    "uploadedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enrollment" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "childName" VARCHAR(80) NOT NULL,
    "cohortId" UUID NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" "EnrollmentSource" NOT NULL,
    "createdBy" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonProgress" (
    "id" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "status" "ProgressStatus" NOT NULL,
    "positionSec" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LessonProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseModule_courseId_position_idx" ON "CourseModule"("courseId", "position");

-- CreateIndex
CREATE INDEX "Lesson_moduleId_position_idx" ON "Lesson"("moduleId", "position");

-- CreateIndex
CREATE INDEX "Lesson_fileId_idx" ON "Lesson"("fileId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonFile_key_key" ON "LessonFile"("key");

-- CreateIndex
CREATE INDEX "Enrollment_cohortId_status_idx" ON "Enrollment"("cohortId", "status");

-- CreateIndex
CREATE INDEX "Enrollment_childId_status_idx" ON "Enrollment"("childId", "status");

-- CreateIndex
CREATE INDEX "Enrollment_parentId_idx" ON "Enrollment"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_childId_cohortId_key" ON "Enrollment"("childId", "cohortId");

-- CreateIndex
CREATE INDEX "LessonProgress_lessonId_idx" ON "LessonProgress"("lessonId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonProgress_enrollmentId_lessonId_key" ON "LessonProgress"("enrollmentId", "lessonId");

-- AddForeignKey
ALTER TABLE "CourseModule" ADD CONSTRAINT "CourseModule_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "CourseModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "LessonFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonProgress" ADD CONSTRAINT "LessonProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Invariants the database enforces even if the API is bypassed (ADR 0011)
ALTER TABLE "Lesson"
  ADD CONSTRAINT "Lesson_file_check" CHECK ("type" NOT IN ('VIDEO', 'FILE') OR "fileId" IS NOT NULL),
  ADD CONSTRAINT "Lesson_text_check" CHECK ("type" <> 'TEXT' OR length("bodyAr") > 0),
  ADD CONSTRAINT "Lesson_live_check" CHECK ("type" <> 'LIVE' OR "liveUrl" LIKE 'https://%'),
  ADD CONSTRAINT "Lesson_duration_check" CHECK ("durationMinutes" IS NULL OR "durationMinutes" BETWEEN 1 AND 600),
  ADD CONSTRAINT "Lesson_title_check" CHECK (length("titleAr") > 0);

ALTER TABLE "CourseModule" ADD CONSTRAINT "CourseModule_title_check" CHECK (length("titleAr") > 0);

ALTER TABLE "LessonFile" ADD CONSTRAINT "LessonFile_size_check" CHECK ("size" > 0 AND "size" <= 209715200);

ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_name_check" CHECK (length("childName") > 0);

ALTER TABLE "LessonProgress"
  ADD CONSTRAINT "LessonProgress_position_check" CHECK ("positionSec" >= 0),
  ADD CONSTRAINT "LessonProgress_completed_check" CHECK (("status" = 'COMPLETED') = ("completedAt" IS NOT NULL));
