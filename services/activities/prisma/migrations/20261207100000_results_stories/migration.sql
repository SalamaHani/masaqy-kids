-- Activities: level results and stories (Step 19, ADR 0019)

-- CreateTable
CREATE TABLE "ActivityResult" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "activity" VARCHAR(40) NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "stars" SMALLINT NOT NULL,
    "bestScore" INTEGER NOT NULL DEFAULT 0,
    "plays" INTEGER NOT NULL DEFAULT 1,
    "firstCompletedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ActivityResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Story" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "titleAr" VARCHAR(80) NOT NULL,
    "titleEn" VARCHAR(80) NOT NULL,
    "summaryAr" VARCHAR(300) NOT NULL,
    "summaryEn" VARCHAR(300) NOT NULL,
    "ageMin" SMALLINT NOT NULL,
    "ageMax" SMALLINT NOT NULL,
    "isFree" BOOLEAN NOT NULL DEFAULT true,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL,
    "createdBy" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Story_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ActivityResult_childId_activity_key_key" ON "ActivityResult"("childId", "activity", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Story_slug_key" ON "Story"("slug");

-- CreateIndex
CREATE INDEX "Story_published_sortOrder_idx" ON "Story"("published", "sortOrder");
