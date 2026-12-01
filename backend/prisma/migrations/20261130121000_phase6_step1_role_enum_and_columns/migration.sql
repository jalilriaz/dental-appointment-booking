-- Phase 6 Step 1 (Part A): Additive Role.DOCTOR enum, User.roles/elevation, Doctor schedule overrides, DoctorTreatment, and nullable doctorId links.
-- Rollback note: DROP TABLE IF EXISTS "DoctorTreatment"; DROP COLUMNS "doctorId" on ClinicalNote/PatientTreatment/LabOrder/Prescription/WaitlistEntry; DROP COLUMNS "userId", "workDayStart", "workDayEnd", "breakStart", "breakEnd", "weeklyWorkingDays", "slotDurationMin", "bufferMin", "acceptingBookings", "displayOrder" on Doctor; DROP COLUMNS "roles", "adminElevatedUntil" on User (PostgreSQL enum value DOCTOR remains unused if rolled back).

ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DOCTOR';

ALTER TABLE "User"
    ADD COLUMN IF NOT EXISTS "roles" "Role"[] NOT NULL DEFAULT ARRAY[]::"Role"[],
    ADD COLUMN IF NOT EXISTS "adminElevatedUntil" TIMESTAMP(3);

ALTER TABLE "Doctor"
    ADD COLUMN IF NOT EXISTS "userId" TEXT,
    ADD COLUMN IF NOT EXISTS "workDayStart" TEXT,
    ADD COLUMN IF NOT EXISTS "workDayEnd" TEXT,
    ADD COLUMN IF NOT EXISTS "breakStart" TEXT,
    ADD COLUMN IF NOT EXISTS "breakEnd" TEXT,
    ADD COLUMN IF NOT EXISTS "weeklyWorkingDays" TEXT,
    ADD COLUMN IF NOT EXISTS "slotDurationMin" INTEGER,
    ADD COLUMN IF NOT EXISTS "bufferMin" INTEGER,
    ADD COLUMN IF NOT EXISTS "acceptingBookings" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "Doctor_userId_key" ON "Doctor"("userId");
DO $$ BEGIN
    ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "DoctorTreatment" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "treatmentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DoctorTreatment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "DoctorTreatment_doctorId_treatmentId_key" ON "DoctorTreatment"("doctorId", "treatmentId");
CREATE INDEX IF NOT EXISTS "DoctorTreatment_treatmentId_idx" ON "DoctorTreatment"("treatmentId");
DO $$ BEGIN
    ALTER TABLE "DoctorTreatment" ADD CONSTRAINT "DoctorTreatment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
    ALTER TABLE "DoctorTreatment" ADD CONSTRAINT "DoctorTreatment_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "Treatment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "ClinicalNote" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "ClinicalNote_doctorId_idx" ON "ClinicalNote"("doctorId");
DO $$ BEGIN
    ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "PatientTreatment" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "PatientTreatment_doctorId_idx" ON "PatientTreatment"("doctorId");
DO $$ BEGIN
    ALTER TABLE "PatientTreatment" ADD CONSTRAINT "PatientTreatment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "LabOrder" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "LabOrder_doctorId_idx" ON "LabOrder"("doctorId");
DO $$ BEGIN
    ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "Prescription" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "Prescription_doctorId_idx" ON "Prescription"("doctorId");
DO $$ BEGIN
    ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "WaitlistEntry" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
CREATE INDEX IF NOT EXISTS "WaitlistEntry_doctorId_idx" ON "WaitlistEntry"("doctorId");
DO $$ BEGIN
    ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
