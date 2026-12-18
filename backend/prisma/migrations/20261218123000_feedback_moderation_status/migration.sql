-- Add 3-state moderation status for patient feedback (PENDING -> APPROVED / REJECTED)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'FeedbackStatus') THEN
    CREATE TYPE "FeedbackStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
END $$;

ALTER TABLE "Feedback"
  ADD COLUMN IF NOT EXISTS "status" "FeedbackStatus" NOT NULL DEFAULT 'PENDING';

-- Preserve existing moderation state: published reviews stay APPROVED, hidden reviews become REJECTED
UPDATE "Feedback"
SET "status" = CASE WHEN "isPublished" = true THEN 'APPROVED'::"FeedbackStatus" ELSE 'REJECTED'::"FeedbackStatus" END;

-- Default new feedback rows to unpublished until Admin approves
ALTER TABLE "Feedback" ALTER COLUMN "isPublished" SET DEFAULT false;

CREATE INDEX IF NOT EXISTS "Feedback_status_createdAt_idx" ON "Feedback"("status", "createdAt");
