-- AlterEnum
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DOCTOR';

-- AlterTable: User (add primaryDoctorId for patients)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "primaryDoctorId" TEXT;

-- AlterTable: Doctor (link one-to-one to User)
ALTER TABLE "Doctor" ADD COLUMN IF NOT EXISTS "userId" TEXT;

-- AlterTable: AuditLog (add role, oldValue, newValue)
ALTER TABLE "AuditLog"
  ADD COLUMN IF NOT EXISTS "role" TEXT,
  ADD COLUMN IF NOT EXISTS "oldValue" JSONB,
  ADD COLUMN IF NOT EXISTS "newValue" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Doctor_userId_key" ON "Doctor"("userId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'User_primaryDoctorId_fkey'
  ) THEN
    ALTER TABLE "User"
      ADD CONSTRAINT "User_primaryDoctorId_fkey"
      FOREIGN KEY ("primaryDoctorId") REFERENCES "Doctor"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Doctor_userId_fkey'
  ) THEN
    ALTER TABLE "Doctor"
      ADD CONSTRAINT "Doctor_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill existing Appointments and Patients to the current lead Doctor
UPDATE "Appointment"
SET "doctorId" = (
  SELECT "id" FROM "Doctor" WHERE "isActive" = true ORDER BY "isLead" DESC, "createdAt" ASC LIMIT 1
)
WHERE "doctorId" IS NULL;

UPDATE "User"
SET "primaryDoctorId" = (
  SELECT "id" FROM "Doctor" WHERE "isActive" = true ORDER BY "isLead" DESC, "createdAt" ASC LIMIT 1
)
WHERE "role" = 'PATIENT' AND "primaryDoctorId" IS NULL;
