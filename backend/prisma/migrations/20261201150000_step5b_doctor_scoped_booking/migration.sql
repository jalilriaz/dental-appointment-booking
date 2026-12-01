-- Step 5B-1: Make Appointment.doctorId NOT NULL and scope overlap exclusion constraint per doctorId.
-- Rollback SQL: see audit/step5b-rollback.sql

CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
DECLARE
  v_count int;
  v_doc_id text;
BEGIN
  SELECT COUNT(*) INTO v_count FROM "Doctor" WHERE "isActive" = true AND "acceptingBookings" = true;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly 1 bookable doctor (isActive AND acceptingBookings) for backfill, found %', v_count;
  END IF;
  SELECT "id" INTO v_doc_id FROM "Doctor" WHERE "isActive" = true AND "acceptingBookings" = true LIMIT 1;
  UPDATE "Appointment" SET "doctorId" = v_doc_id WHERE "doctorId" IS NULL;
END $$;

ALTER TABLE "Appointment" ALTER COLUMN "doctorId" SET NOT NULL;

ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_no_overlap_per_doctor"
  EXCLUDE USING gist ("doctorId" WITH =, tsrange("startTime", "endTime", '[)'::text) WITH &&)
  WHERE (status <> 'CANCELLED'::"ApptStatus");

ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_no_overlap_active";
