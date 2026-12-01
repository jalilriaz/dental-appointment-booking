-- Additive migration: SystemSettings.slotPackingEnabled (Boolean, default true)
-- Rollback note: ALTER TABLE "SystemSettings" DROP COLUMN IF EXISTS "slotPackingEnabled";

ALTER TABLE "SystemSettings"
  ADD COLUMN IF NOT EXISTS "slotPackingEnabled" BOOLEAN NOT NULL DEFAULT true;
