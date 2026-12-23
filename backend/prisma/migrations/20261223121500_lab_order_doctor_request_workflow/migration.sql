-- AlterEnum
ALTER TYPE "LabOrderStatus" ADD VALUE IF NOT EXISTS 'REQUESTED';

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LabOrder_doctorId_idx" ON "LabOrder"("doctorId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'LabOrder_doctorId_fkey'
  ) THEN
    ALTER TABLE "LabOrder"
      ADD CONSTRAINT "LabOrder_doctorId_fkey"
      FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
