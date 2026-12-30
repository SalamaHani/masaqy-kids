-- CreateEnum
CREATE TYPE "ProjectCategory" AS ENUM ('ROBOTICS', 'AI', 'CODING', 'ENGINEERING', 'SCIENCE', 'INVENTIONS', 'CREATIVE');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "Certificate" (
    "id" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "childName" VARCHAR(80) NOT NULL,
    "courseNameAr" VARCHAR(120) NOT NULL,
    "courseNameEn" VARCHAR(120) NOT NULL,
    "programNameAr" VARCHAR(120) NOT NULL,
    "programNameEn" VARCHAR(120) NOT NULL,
    "hours" SMALLINT NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL,
    "issuedBy" UUID NOT NULL,
    "issuedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(3),
    "revokeReason" VARCHAR(300) NOT NULL DEFAULT '',

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "childName" VARCHAR(40) NOT NULL,
    "category" "ProjectCategory" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" VARCHAR(2000) NOT NULL DEFAULT '',
    "showName" BOOLEAN NOT NULL DEFAULT false,
    "showsChild" BOOLEAN NOT NULL DEFAULT false,
    "status" "ProjectStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewNote" VARCHAR(500) NOT NULL DEFAULT '',
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMPTZ(3),
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectImage" (
    "id" UUID NOT NULL,
    "projectId" UUID,
    "childId" UUID NOT NULL,
    "key" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(40) NOT NULL,
    "size" INTEGER NOT NULL,
    "position" SMALLINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_enrollmentId_key" ON "Certificate"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_code_key" ON "Certificate"("code");

-- CreateIndex
CREATE INDEX "Certificate_childId_idx" ON "Certificate"("childId");

-- CreateIndex
CREATE INDEX "Certificate_parentId_idx" ON "Certificate"("parentId");

-- CreateIndex
CREATE INDEX "Certificate_issuedAt_idx" ON "Certificate"("issuedAt");

-- CreateIndex
CREATE INDEX "Project_status_publishedAt_idx" ON "Project"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "Project_childId_createdAt_idx" ON "Project"("childId", "createdAt");

-- CreateIndex
CREATE INDEX "Project_parentId_idx" ON "Project"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectImage_key_key" ON "ProjectImage"("key");

-- CreateIndex
CREATE INDEX "ProjectImage_projectId_position_idx" ON "ProjectImage"("projectId", "position");

-- CreateIndex
CREATE INDEX "ProjectImage_childId_projectId_idx" ON "ProjectImage"("childId", "projectId");

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectImage" ADD CONSTRAINT "ProjectImage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- data rules the database enforces itself (Step 15)
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_hours_check" CHECK ("hours" >= 0 AND "hours" <= 1000);
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_revoked_reason_check"
  CHECK (("revokedAt" IS NULL AND "revokeReason" = '') OR ("revokedAt" IS NOT NULL AND "revokeReason" <> ''));
ALTER TABLE "Project" ADD CONSTRAINT "Project_published_check"
  CHECK (("status" = 'APPROVED') = ("publishedAt" IS NOT NULL));
ALTER TABLE "Project" ADD CONSTRAINT "Project_reviewed_check"
  CHECK ("status" IN ('SUBMITTED', 'WITHDRAWN') OR ("reviewedAt" IS NOT NULL AND "reviewedBy" IS NOT NULL));
ALTER TABLE "ProjectImage" ADD CONSTRAINT "ProjectImage_size_check" CHECK ("size" > 0 AND "size" <= 5242880);
