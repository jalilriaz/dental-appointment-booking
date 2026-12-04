-- Additive migration: Payment.doctorId snapshot for doctor revenue attribution
-- Rollback note: ALTER TABLE "Payment" DROP COLUMN IF EXISTS "doctorId";

ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "Payment_doctorId_idx" ON "Payment"("doctorId");
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_doctorId_fkey"
  FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "Payment" p
SET "doctorId" = pt."doctorId"
FROM "PatientTreatment" pt
WHERE p."patientTreatmentId" = pt."id"
  AND p."doctorId" IS NULL
  AND pt."doctorId" IS NOT NULL;
