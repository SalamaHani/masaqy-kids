-- separate migration: a new enum value cannot be used in the transaction that adds it
-- a held seat always has an expiry and an order; nothing else has an expiry
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_hold_check"
  CHECK (("status" = 'PENDING') = ("holdExpiresAt" IS NOT NULL) AND ("status" <> 'PENDING' OR "orderId" IS NOT NULL));
