-- CreateEnum
CREATE TYPE "QuestionKind" AS ENUM ('SINGLE', 'MULTIPLE', 'MATCHING', 'ORDERING', 'SHORT');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('SUBMITTED', 'REVIEWED');

-- CreateTable
CREATE TABLE "Quiz" (
    "id" UUID NOT NULL,
    "lessonId" UUID NOT NULL,
    "passPercent" SMALLINT NOT NULL DEFAULT 60,
    "maxAttempts" SMALLINT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Quiz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizQuestion" (
    "id" UUID NOT NULL,
    "quizId" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "kind" "QuestionKind" NOT NULL,
    "promptAr" VARCHAR(500) NOT NULL,
    "promptEn" VARCHAR(500) NOT NULL DEFAULT '',
    "imageFileId" UUID,
    "points" SMALLINT NOT NULL DEFAULT 1,
    "content" JSONB NOT NULL,

    CONSTRAINT "QuizQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" UUID NOT NULL,
    "quizId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "number" SMALLINT NOT NULL,
    "answers" JSONB NOT NULL,
    "results" JSONB NOT NULL,
    "score" SMALLINT NOT NULL,
    "maxScore" SMALLINT NOT NULL,
    "percent" SMALLINT NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuizAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" UUID NOT NULL,
    "cohortId" UUID NOT NULL,
    "titleAr" VARCHAR(150) NOT NULL,
    "titleEn" VARCHAR(150) NOT NULL DEFAULT '',
    "instructionsAr" VARCHAR(6000) NOT NULL DEFAULT '',
    "instructionsEn" VARCHAR(6000) NOT NULL DEFAULT '',
    "dueAt" TIMESTAMPTZ(3),
    "maxScore" SMALLINT NOT NULL DEFAULT 10,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "text" VARCHAR(6000) NOT NULL DEFAULT '',
    "status" "SubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "late" BOOLEAN NOT NULL DEFAULT false,
    "score" SMALLINT,
    "feedback" VARCHAR(3000) NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),
    "reviewerId" UUID,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionFile" (
    "id" UUID NOT NULL,
    "key" VARCHAR(200) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(60) NOT NULL,
    "size" INTEGER NOT NULL,
    "childId" UUID NOT NULL,
    "submissionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Quiz_lessonId_key" ON "Quiz"("lessonId");

-- CreateIndex
CREATE INDEX "QuizQuestion_imageFileId_idx" ON "QuizQuestion"("imageFileId");

-- CreateIndex
CREATE UNIQUE INDEX "QuizQuestion_quizId_position_key" ON "QuizQuestion"("quizId", "position");

-- CreateIndex
CREATE INDEX "QuizAttempt_quizId_idx" ON "QuizAttempt"("quizId");

-- CreateIndex
CREATE UNIQUE INDEX "QuizAttempt_enrollmentId_quizId_number_key" ON "QuizAttempt"("enrollmentId", "quizId", "number");

-- CreateIndex
CREATE INDEX "Assignment_cohortId_published_idx" ON "Assignment"("cohortId", "published");

-- CreateIndex
CREATE INDEX "Submission_enrollmentId_idx" ON "Submission"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_assignmentId_enrollmentId_key" ON "Submission"("assignmentId", "enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "SubmissionFile_key_key" ON "SubmissionFile"("key");

-- CreateIndex
CREATE INDEX "SubmissionFile_childId_idx" ON "SubmissionFile"("childId");

-- CreateIndex
CREATE INDEX "SubmissionFile_submissionId_idx" ON "SubmissionFile"("submissionId");

-- AddForeignKey
ALTER TABLE "Quiz" ADD CONSTRAINT "Quiz_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizQuestion" ADD CONSTRAINT "QuizQuestion_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "LessonFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "Quiz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuizAttempt" ADD CONSTRAINT "QuizAttempt_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubmissionFile" ADD CONSTRAINT "SubmissionFile_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Invariants the database enforces even if the API is bypassed (ADR 0013)
ALTER TABLE "Quiz"
  ADD CONSTRAINT "Quiz_pass_check" CHECK ("passPercent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "Quiz_attempts_check" CHECK ("maxAttempts" IS NULL OR "maxAttempts" BETWEEN 1 AND 20);

ALTER TABLE "QuizQuestion"
  ADD CONSTRAINT "QuizQuestion_points_check" CHECK ("points" BETWEEN 1 AND 10),
  ADD CONSTRAINT "QuizQuestion_position_check" CHECK ("position" >= 0),
  ADD CONSTRAINT "QuizQuestion_prompt_check" CHECK (length("promptAr") > 0);

ALTER TABLE "QuizAttempt"
  ADD CONSTRAINT "QuizAttempt_score_check" CHECK ("score" >= 0 AND "score" <= "maxScore"),
  ADD CONSTRAINT "QuizAttempt_percent_check" CHECK ("percent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "QuizAttempt_number_check" CHECK ("number" >= 1);

ALTER TABLE "Assignment"
  ADD CONSTRAINT "Assignment_score_check" CHECK ("maxScore" BETWEEN 1 AND 100),
  ADD CONSTRAINT "Assignment_title_check" CHECK (length("titleAr") > 0);

ALTER TABLE "Submission"
  ADD CONSTRAINT "Submission_score_check" CHECK ("score" IS NULL OR "score" >= 0),
  ADD CONSTRAINT "Submission_review_check" CHECK (("status" = 'REVIEWED') = ("reviewedAt" IS NOT NULL));

ALTER TABLE "SubmissionFile"
  ADD CONSTRAINT "SubmissionFile_size_check" CHECK ("size" > 0 AND "size" <= 10485760);
