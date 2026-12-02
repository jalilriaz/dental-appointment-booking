-- Rollback SQL for 20261202080000_reconcile_doctor_fk_and_image_default
BEGIN;

ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_doctorId_fkey";
ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_doctorId_fkey"
  FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Doctor" ALTER COLUMN "image" DROP DEFAULT;

COMMIT;
