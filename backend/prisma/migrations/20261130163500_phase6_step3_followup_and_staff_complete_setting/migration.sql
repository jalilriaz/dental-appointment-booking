-- Phase 6 Step 3: Additive Appointment.followUpInstruction and SystemSettings.allowStaffCompleteFallback
-- Rollback note: ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "followUpInstruction"; ALTER TABLE "SystemSettings" DROP COLUMN IF EXISTS "allowStaffCompleteFallback";

ALTER TABLE "Appointment"
    ADD COLUMN IF NOT EXISTS "followUpInstruction" TEXT;

ALTER TABLE "SystemSettings"
    ADD COLUMN IF NOT EXISTS "allowStaffCompleteFallback" BOOLEAN NOT NULL DEFAULT true;
