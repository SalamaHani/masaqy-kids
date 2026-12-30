-- CreateEnum
CREATE TYPE "SectionType" AS ENUM ('HERO', 'TEXT', 'CARDS', 'CTA');

-- CreateEnum
CREATE TYPE "FaqCategory" AS ENUM ('GENERAL', 'REGISTRATION', 'COURSES', 'PROGRESS', 'CERTIFICATES', 'PARTNERSHIPS', 'CONTACT');

-- CreateEnum
CREATE TYPE "InstitutionType" AS ENUM ('SCHOOL', 'NURSERY', 'TRAINING_CENTER', 'OTHER');

-- CreateEnum
CREATE TYPE "ContactTopic" AS ENUM ('GENERAL', 'REGISTRATION', 'PAYMENT', 'TECHNICAL', 'PARTNERSHIP', 'OTHER');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'CLOSED');

-- CreateTable
CREATE TABLE "Page" (
    "key" VARCHAR(32) NOT NULL,
    "titleAr" VARCHAR(120) NOT NULL,
    "titleEn" VARCHAR(120) NOT NULL,
    "descriptionAr" VARCHAR(300) NOT NULL,
    "descriptionEn" VARCHAR(300) NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedBy" UUID,

    CONSTRAINT "Page_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Section" (
    "id" UUID NOT NULL,
    "pageKey" VARCHAR(32) NOT NULL,
    "key" VARCHAR(40) NOT NULL,
    "type" "SectionType" NOT NULL,
    "position" INTEGER NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Section_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaqItem" (
    "id" UUID NOT NULL,
    "category" "FaqCategory" NOT NULL,
    "questionAr" VARCHAR(300) NOT NULL,
    "questionEn" VARCHAR(300) NOT NULL,
    "answerAr" VARCHAR(3000) NOT NULL,
    "answerEn" VARCHAR(3000) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FaqItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedBy" UUID,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" UUID NOT NULL,
    "objectKey" VARCHAR(200) NOT NULL,
    "mime" VARCHAR(40) NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "altAr" VARCHAR(200) NOT NULL,
    "altEn" VARCHAR(200) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" UUID NOT NULL,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartnershipRequest" (
    "id" UUID NOT NULL,
    "institutionName" VARCHAR(150) NOT NULL,
    "institutionType" "InstitutionType" NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "contactName" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "approxChildren" INTEGER NOT NULL,
    "ageGroups" VARCHAR(8)[],
    "programType" VARCHAR(120) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'NEW',
    "notes" VARCHAR(4000),
    "ip" VARCHAR(45),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PartnershipRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(20),
    "topic" "ContactTopic" NOT NULL,
    "message" VARCHAR(3000) NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'NEW',
    "notes" VARCHAR(4000),
    "ip" VARCHAR(45),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "action" VARCHAR(64) NOT NULL,
    "targetType" VARCHAR(40),
    "targetId" VARCHAR(64),
    "ip" VARCHAR(45),
    "requestId" VARCHAR(128),
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Section_pageKey_position_idx" ON "Section"("pageKey", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Section_pageKey_key_key" ON "Section"("pageKey", "key");

-- CreateIndex
CREATE INDEX "FaqItem_category_position_idx" ON "FaqItem"("category", "position");

-- CreateIndex
CREATE UNIQUE INDEX "MediaAsset_objectKey_key" ON "MediaAsset"("objectKey");

-- CreateIndex
CREATE INDEX "MediaAsset_createdAt_idx" ON "MediaAsset"("createdAt");

-- CreateIndex
CREATE INDEX "PartnershipRequest_status_createdAt_idx" ON "PartnershipRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ContactMessage_status_createdAt_idx" ON "ContactMessage"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- AddForeignKey
ALTER TABLE "Section" ADD CONSTRAINT "Section_pageKey_fkey" FOREIGN KEY ("pageKey") REFERENCES "Page"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- Staff changes cannot be rewritten.
CREATE FUNCTION "audit_log_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;
CREATE TRIGGER "AuditLog_no_update_delete" BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_immutable"();
CREATE TRIGGER "AuditLog_no_truncate" BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_log_immutable"();

-- Site settings is a single row.
ALTER TABLE "SiteSetting" ADD CONSTRAINT "SiteSetting_single_row" CHECK ("id" = 1);
-- Sane values in the public forms.
ALTER TABLE "PartnershipRequest" ADD CONSTRAINT "PartnershipRequest_children_range" CHECK ("approxChildren" BETWEEN 1 AND 100000);
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_size_limit" CHECK ("size" > 0 AND "size" <= 5242880);
