-- Reconcile schema drift: Appointment_doctorId_fkey ON DELETE RESTRICT + Doctor.image default
-- Rollback SQL: see audit/drift-rollback.sql

ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_doctorId_fkey";
ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_doctorId_fkey"
  FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Doctor" ALTER COLUMN "image" SET DEFAULT '/doctor-placeholder.webp';
