-- Add customizable Receipt Template JSON configuration to SystemSettings
ALTER TABLE "SystemSettings"
  ADD COLUMN IF NOT EXISTS "receiptTemplate" JSONB;
