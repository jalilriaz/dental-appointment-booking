-- Additive migration: hide waitlist via SystemSettings.waitlistEnabled (default false) and link LabOrder.expenseId -> Expense.id
-- Rollback note:
--   ALTER TABLE "LabOrder" DROP CONSTRAINT IF EXISTS "LabOrder_expenseId_fkey";
--   DROP INDEX IF EXISTS "LabOrder_expenseId_key";
--   ALTER TABLE "LabOrder" DROP COLUMN IF EXISTS "expenseId";
--   ALTER TABLE "SystemSettings" DROP COLUMN IF EXISTS "waitlistEnabled";

ALTER TABLE "SystemSettings"
ADD COLUMN IF NOT EXISTS "waitlistEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "LabOrder"
ADD COLUMN IF NOT EXISTS "expenseId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "LabOrder_expenseId_key" ON "LabOrder"("expenseId");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'LabOrder_expenseId_fkey'
    ) THEN
        ALTER TABLE "LabOrder"
        ADD CONSTRAINT "LabOrder_expenseId_fkey"
        FOREIGN KEY ("expenseId") REFERENCES "Expense"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
