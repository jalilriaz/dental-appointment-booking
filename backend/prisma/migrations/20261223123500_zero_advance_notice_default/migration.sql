-- AlterTable
ALTER TABLE "SystemSettings" ALTER COLUMN "advanceNoticeMin" SET DEFAULT 0;

-- Update existing clinic settings to 0 minutes advance notice for instant booking
UPDATE "SystemSettings" SET "advanceNoticeMin" = 0;
