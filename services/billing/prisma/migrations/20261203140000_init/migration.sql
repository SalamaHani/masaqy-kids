-- the "billing" schema is created by infra/docker/postgres/init (ADR 0002)

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('MOYASAR', 'FREE');

-- CreateTable
CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "number" VARCHAR(20),
    "parentId" UUID NOT NULL,
    "childId" UUID NOT NULL,
    "childName" VARCHAR(80) NOT NULL,
    "cohortId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "courseSlug" VARCHAR(80) NOT NULL,
    "courseNameAr" VARCHAR(120) NOT NULL,
    "courseNameEn" VARCHAR(120) NOT NULL,
    "programNameAr" VARCHAR(120) NOT NULL,
    "programNameEn" VARCHAR(120) NOT NULL,
    "cohortStartsAt" TIMESTAMPTZ(3),
    "amountHalalas" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'SAR',
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "provider" "PaymentProvider" NOT NULL,
    "providerInvoiceId" VARCHAR(64),
    "checkoutUrl" VARCHAR(500),
    "providerPaymentId" VARCHAR(64),
    "termsVersion" VARCHAR(20) NOT NULL,
    "termsAcceptedAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "paidAt" TIMESTAMPTZ(3),
    "enrollmentConfirmedAt" TIMESTAMPTZ(3),
    "failedAt" TIMESTAMPTZ(3),
    "cancelledAt" TIMESTAMPTZ(3),
    "refundedAt" TIMESTAMPTZ(3),
    "statusReason" VARCHAR(300) NOT NULL DEFAULT '',
    "refundedBy" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" UUID NOT NULL,
    "providerEventId" VARCHAR(64) NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "live" BOOLEAN NOT NULL,
    "orderId" UUID,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(3),

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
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
CREATE UNIQUE INDEX "Order_number_key" ON "Order"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Order_enrollmentId_key" ON "Order"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_providerInvoiceId_key" ON "Order"("providerInvoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_providerPaymentId_key" ON "Order"("providerPaymentId");

-- CreateIndex
CREATE INDEX "Order_parentId_createdAt_idx" ON "Order"("parentId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_status_expiresAt_idx" ON "Order"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "Order_cohortId_idx" ON "Order"("cohortId");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_providerEventId_key" ON "WebhookEvent"("providerEventId");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");


-- ---------- rules the database enforces itself ----------
ALTER TABLE "Order" ADD CONSTRAINT "Order_amount_check" CHECK ("amountHalalas" >= 0);
ALTER TABLE "Order" ADD CONSTRAINT "Order_currency_check" CHECK ("currency" = 'SAR');
-- a free order never touches Moyasar; a paid one is never free
ALTER TABLE "Order" ADD CONSTRAINT "Order_free_check"
  CHECK (("provider" = 'FREE') = ("amountHalalas" = 0));
-- each state carries its own timestamp
ALTER TABLE "Order" ADD CONSTRAINT "Order_paid_check"
  CHECK ("status" NOT IN ('PAID', 'REFUNDED') OR ("paidAt" IS NOT NULL AND "number" IS NOT NULL));
ALTER TABLE "Order" ADD CONSTRAINT "Order_refunded_check"
  CHECK (("status" = 'REFUNDED') = ("refundedAt" IS NOT NULL));
ALTER TABLE "Order" ADD CONSTRAINT "Order_cancelled_check"
  CHECK ("status" <> 'CANCELLED' OR "cancelledAt" IS NOT NULL);
ALTER TABLE "Order" ADD CONSTRAINT "Order_failed_check"
  CHECK ("status" <> 'FAILED' OR "failedAt" IS NOT NULL);

-- receipt numbers: one gap-free-enough sequence (MK-<year>-<6 digits>)
CREATE SEQUENCE "receipt_seq" START 1;
-- money-related actions cannot be rewritten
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

