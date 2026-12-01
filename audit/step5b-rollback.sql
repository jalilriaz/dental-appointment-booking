-- Rollback SQL for Step 5B-1 (20261201150000_step5b_doctor_scoped_booking)
BEGIN;

ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_no_overlap_per_doctor";

ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_no_overlap_active"
  EXCLUDE USING gist (tsrange("startTime", "endTime", '[)'::text) WITH &&)
  WHERE (status <> 'CANCELLED'::"ApptStatus");

ALTER TABLE "Appointment" ALTER COLUMN "doctorId" DROP NOT NULL;

COMMIT;
