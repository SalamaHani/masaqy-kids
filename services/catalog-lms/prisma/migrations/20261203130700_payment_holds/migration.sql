-- AlterEnum
ALTER TYPE "EnrollmentStatus" ADD VALUE 'PENDING';

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "holdExpiresAt" TIMESTAMPTZ(3),
ADD COLUMN     "orderId" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "Enrollment_orderId_key" ON "Enrollment"("orderId");


