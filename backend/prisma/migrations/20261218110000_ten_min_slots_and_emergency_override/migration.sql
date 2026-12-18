-- Default clinic slot duration to 10 minutes
ALTER TABLE "SystemSettings" ALTER COLUMN "slotDurationMin" SET DEFAULT 10;

-- Allow Staff/Admin emergency override appointments (isEmergency = true) to squeeze in
-- while keeping database-level overlap protection for all normal appointments.
ALTER TABLE "Appointment" DROP CONSTRAINT IF EXISTS "Appointment_no_overlap_per_doctor";
ALTER TABLE "Appointment"
  ADD CONSTRAINT "Appointment_no_overlap_per_doctor"
  EXCLUDE USING gist (
    "doctorId" WITH =,
    tsrange("startTime", "endTime", '[)') WITH &&
  )
  WHERE (status <> 'CANCELLED'::"ApptStatus" AND "isEmergency" = false);
