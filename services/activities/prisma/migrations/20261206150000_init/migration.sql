-- Activities service (Step 18, ADR 0018)

-- CreateEnum
CREATE TYPE "ArtworkKind" AS ENUM ('COLORING', 'STUDIO');

-- CreateTable
CREATE TABLE "ActivitySession" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "activity" VARCHAR(40) NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "level" SMALLINT,
    "score" INTEGER,

    CONSTRAINT "ActivitySession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ColoringCategory" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "nameAr" VARCHAR(60) NOT NULL,
    "nameEn" VARCHAR(60) NOT NULL,
    "icon" VARCHAR(30) NOT NULL DEFAULT 'Palette',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ColoringCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ColoringTemplate" (
    "id" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "titleAr" VARCHAR(80) NOT NULL,
    "titleEn" VARCHAR(80) NOT NULL,
    "art" JSONB NOT NULL,
    "ageMin" SMALLINT NOT NULL,
    "ageMax" SMALLINT NOT NULL,
    "isFree" BOOLEAN NOT NULL DEFAULT true,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdBy" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ColoringTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Artwork" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "kind" "ArtworkKind" NOT NULL,
    "templateId" UUID,
    "title" VARCHAR(80) NOT NULL,
    "fileKey" VARCHAR(120) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "state" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Artwork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "actorId" UUID,
    "targetType" VARCHAR(40),
    "targetId" UUID,
    "metadata" JSONB,
    "ip" VARCHAR(64),
    "requestId" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ActivitySession_childId_startedAt_idx" ON "ActivitySession"("childId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "ActivitySession_activity_startedAt_idx" ON "ActivitySession"("activity", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ColoringCategory_slug_key" ON "ColoringCategory"("slug");

-- CreateIndex
CREATE INDEX "ColoringTemplate_categoryId_published_sortOrder_idx" ON "ColoringTemplate"("categoryId", "published", "sortOrder");

-- CreateIndex
CREATE INDEX "Artwork_childId_updatedAt_idx" ON "Artwork"("childId", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "Artwork_parentId_idx" ON "Artwork"("parentId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "ColoringTemplate" ADD CONSTRAINT "ColoringTemplate_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ColoringCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Artwork" ADD CONSTRAINT "Artwork_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ColoringTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

