-- Phase 6 Step 2: Bump tokenVersion once so existing sessions re-authenticate with multi-role tokens and clear elevation timestamps.
-- Rollback note: Non-destructive session invalidation; users log in again cleanly.

UPDATE "User"
SET "tokenVersion" = "tokenVersion" + 1,
    "adminElevatedUntil" = NULL;
