-- CreateEnum
CREATE TYPE "ProgramField" AS ENUM ('AI', 'ROBOTICS', 'CODING', 'ENGINEERING', 'SCIENCE', 'GAMES', 'ENTREPRENEURSHIP', 'FUTURE_TECH');

-- CreateEnum
CREATE TYPE "Level" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS');

-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('IN_PERSON', 'ONLINE', 'HYBRID');

-- CreateTable
CREATE TABLE "Program" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "field" "ProgramField" NOT NULL,
    "level" "Level" NOT NULL DEFAULT 'ALL_LEVELS',
    "ageMin" SMALLINT NOT NULL,
    "ageMax" SMALLINT NOT NULL,
    "nameAr" VARCHAR(120) NOT NULL,
    "nameEn" VARCHAR(120) NOT NULL,
    "summaryAr" VARCHAR(400) NOT NULL,
    "summaryEn" VARCHAR(400) NOT NULL,
    "descriptionAr" VARCHAR(6000) NOT NULL DEFAULT '',
    "descriptionEn" VARCHAR(6000) NOT NULL DEFAULT '',
    "pathway" JSONB NOT NULL DEFAULT '[]',
    "projects" JSONB NOT NULL DEFAULT '[]',
    "modules" JSONB NOT NULL DEFAULT '[]',
    "tools" VARCHAR(60)[] DEFAULT ARRAY[]::VARCHAR(60)[],
    "methodAr" VARCHAR(2000) NOT NULL DEFAULT '',
    "methodEn" VARCHAR(2000) NOT NULL DEFAULT '',
    "requirementsAr" VARCHAR(2000) NOT NULL DEFAULT '',
    "requirementsEn" VARCHAR(2000) NOT NULL DEFAULT '',
    "totalHours" SMALLINT,
    "imageId" UUID,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "programId" UUID NOT NULL,
    "level" "Level" NOT NULL,
    "ageMin" SMALLINT NOT NULL,
    "ageMax" SMALLINT NOT NULL,
    "nameAr" VARCHAR(120) NOT NULL,
    "nameEn" VARCHAR(120) NOT NULL,
    "summaryAr" VARCHAR(400) NOT NULL,
    "summaryEn" VARCHAR(400) NOT NULL,
    "descriptionAr" VARCHAR(6000) NOT NULL DEFAULT '',
    "descriptionEn" VARCHAR(6000) NOT NULL DEFAULT '',
    "objectives" JSONB NOT NULL DEFAULT '[]',
    "skills" JSONB NOT NULL DEFAULT '[]',
    "prerequisitesAr" VARCHAR(1000) NOT NULL DEFAULT '',
    "prerequisitesEn" VARCHAR(1000) NOT NULL DEFAULT '',
    "sessionsCount" SMALLINT NOT NULL,
    "sessionMinutes" SMALLINT NOT NULL,
    "durationWeeks" SMALLINT NOT NULL,
    "deliveryMode" "DeliveryMode" NOT NULL,
    "priceHalalas" INTEGER NOT NULL,
    "cancellationPolicyAr" VARCHAR(3000) NOT NULL DEFAULT '',
    "cancellationPolicyEn" VARCHAR(3000) NOT NULL DEFAULT '',
    "imageId" UUID,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Program_slug_key" ON "Program"("slug");

-- CreateIndex
CREATE INDEX "Program_published_field_idx" ON "Program"("published", "field");

-- CreateIndex
CREATE INDEX "Program_published_featured_position_idx" ON "Program"("published", "featured", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Course_slug_key" ON "Course"("slug");

-- CreateIndex
CREATE INDEX "Course_programId_idx" ON "Course"("programId");

-- CreateIndex
CREATE INDEX "Course_published_level_idx" ON "Course"("published", "level");

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Catalog rules enforced by the database.
ALTER TABLE "Program" ADD CONSTRAINT "Program_age_range" CHECK ("ageMin" BETWEEN 3 AND 18 AND "ageMax" BETWEEN 3 AND 18 AND "ageMin" <= "ageMax");
ALTER TABLE "Program" ADD CONSTRAINT "Program_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Program" ADD CONSTRAINT "Program_hours" CHECK ("totalHours" IS NULL OR "totalHours" BETWEEN 1 AND 2000);
ALTER TABLE "Course" ADD CONSTRAINT "Course_age_range" CHECK ("ageMin" BETWEEN 3 AND 18 AND "ageMax" BETWEEN 3 AND 18 AND "ageMin" <= "ageMax");
ALTER TABLE "Course" ADD CONSTRAINT "Course_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
ALTER TABLE "Course" ADD CONSTRAINT "Course_sessions" CHECK ("sessionsCount" BETWEEN 1 AND 200 AND "sessionMinutes" BETWEEN 15 AND 480 AND "durationWeeks" BETWEEN 1 AND 104);
ALTER TABLE "Course" ADD CONSTRAINT "Course_price" CHECK ("priceHalalas" BETWEEN 0 AND 100000000);
