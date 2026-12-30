-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('PUBLISH_NAME', 'PUBLISH_IMAGE', 'PUBLISH_VOICE', 'PUBLISH_WORK');

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "childId" UUID;

-- CreateTable
CREATE TABLE "ChildProfile" (
    "id" UUID NOT NULL,
    "parentId" UUID NOT NULL,
    "displayName" VARCHAR(40) NOT NULL,
    "birthYear" SMALLINT NOT NULL,
    "schoolGrade" VARCHAR(4),
    "interests" VARCHAR(32)[],
    "avatar" VARCHAR(32) NOT NULL,
    "username" VARCHAR(40) NOT NULL,
    "pinHash" VARCHAR(255),
    "failedPinAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(3),
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ChildProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsentRecord" (
    "id" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "type" "ConsentType" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "actorId" UUID NOT NULL,
    "policyVersion" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChildProfile_username_key" ON "ChildProfile"("username");

-- CreateIndex
CREATE INDEX "ChildProfile_parentId_idx" ON "ChildProfile"("parentId");

-- CreateIndex
CREATE INDEX "ConsentRecord_childId_type_createdAt_idx" ON "ConsentRecord"("childId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "Session_childId_revokedAt_idx" ON "Session"("childId", "revokedAt");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_childId_fkey" FOREIGN KEY ("childId") REFERENCES "ChildProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChildProfile" ADD CONSTRAINT "ChildProfile_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsentRecord" ADD CONSTRAINT "ConsentRecord_childId_fkey" FOREIGN KEY ("childId") REFERENCES "ChildProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data rules enforced by the database, not only by the API.
ALTER TABLE "ChildProfile" ADD CONSTRAINT "ChildProfile_username_format" CHECK ("username" ~ '^[a-z]+-[a-z]+-[0-9]{2,4}$');
ALTER TABLE "ChildProfile" ADD CONSTRAINT "ChildProfile_birthYear_range" CHECK ("birthYear" BETWEEN 2000 AND 2100);
ALTER TABLE "ChildProfile" ADD CONSTRAINT "ChildProfile_interests_max" CHECK (cardinality("interests") <= 8);

-- Consent history cannot be rewritten. Rows disappear only when the child profile itself is
-- deleted (the parent's right to erasure), so DELETE stays allowed for that cascade.
CREATE FUNCTION "consent_record_immutable"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ConsentRecord history cannot be changed' USING ERRCODE = 'insufficient_privilege';
END;
$$;
CREATE TRIGGER "ConsentRecord_no_update"
  BEFORE UPDATE ON "ConsentRecord"
  FOR EACH ROW EXECUTE FUNCTION "consent_record_immutable"();
