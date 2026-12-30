-- CreateEnum
CREATE TYPE "CohortStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateTable
CREATE TABLE "Cohort" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "trainerId" UUID,
    "trainerName" VARCHAR(120) NOT NULL DEFAULT '',
    "locationAr" VARCHAR(300) NOT NULL DEFAULT '',
    "locationEn" VARCHAR(300) NOT NULL DEFAULT '',
    "capacity" SMALLINT NOT NULL,
    "seatsTaken" SMALLINT NOT NULL DEFAULT 0,
    "enrollmentOpensAt" TIMESTAMPTZ(3),
    "enrollmentClosesAt" TIMESTAMPTZ(3),
    "enrollmentClosed" BOOLEAN NOT NULL DEFAULT false,
    "status" "CohortStatus" NOT NULL DEFAULT 'ACTIVE',
    "published" BOOLEAN NOT NULL DEFAULT false,
    "weekdays" SMALLINT[],
    "startTime" VARCHAR(5) NOT NULL,
    "startsAt" TIMESTAMPTZ(3),
    "endsAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Cohort_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CohortSession" (
    "id" UUID NOT NULL,
    "cohortId" UUID NOT NULL,
    "index" SMALLINT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "minutes" SMALLINT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "CohortSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Cohort_courseId_startsAt_idx" ON "Cohort"("courseId", "startsAt");

-- CreateIndex
CREATE INDEX "Cohort_trainerId_idx" ON "Cohort"("trainerId");

-- CreateIndex
CREATE INDEX "Cohort_published_status_startsAt_idx" ON "Cohort"("published", "status", "startsAt");

-- CreateIndex
CREATE INDEX "CohortSession_startsAt_idx" ON "CohortSession"("startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "CohortSession_cohortId_index_key" ON "CohortSession"("cohortId", "index");

-- AddForeignKey
ALTER TABLE "Cohort" ADD CONSTRAINT "Cohort_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CohortSession" ADD CONSTRAINT "CohortSession_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Invariants the database enforces even if the API is bypassed (ADR 0010)
ALTER TABLE "Cohort"
  ADD CONSTRAINT "Cohort_capacity_check" CHECK ("capacity" BETWEEN 1 AND 200),
  ADD CONSTRAINT "Cohort_seats_check" CHECK ("seatsTaken" >= 0 AND "seatsTaken" <= "capacity"),
  ADD CONSTRAINT "Cohort_window_check" CHECK ("enrollmentOpensAt" IS NULL OR "enrollmentClosesAt" IS NULL OR "enrollmentOpensAt" < "enrollmentClosesAt"),
  ADD CONSTRAINT "Cohort_dates_check" CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "startsAt" <= "endsAt"),
  ADD CONSTRAINT "Cohort_time_check" CHECK ("startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT "Cohort_weekdays_check" CHECK (cardinality("weekdays") BETWEEN 1 AND 7 AND "weekdays" <@ ARRAY[0,1,2,3,4,5,6]::smallint[]),
  ADD CONSTRAINT "Cohort_trainer_check" CHECK ("trainerId" IS NULL OR length("trainerName") > 0);

ALTER TABLE "CohortSession"
  ADD CONSTRAINT "CohortSession_index_check" CHECK ("index" BETWEEN 1 AND 200),
  ADD CONSTRAINT "CohortSession_minutes_check" CHECK ("minutes" BETWEEN 15 AND 480);
