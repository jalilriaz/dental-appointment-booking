-- Family members may share a phone number, and CNIC is now kept
DROP INDEX "User_phone_key";
ALTER TABLE "User" ADD COLUMN "cnic" TEXT;

-- Family members saved without a number get the one their visits were booked with
UPDATE "User" u SET "phone" = (
    SELECT a."guestPhone" FROM "Appointment" a
    WHERE a."patientId" = u."id" AND a."guestPhone" LIKE '+92%'
    ORDER BY a."startTime" DESC LIMIT 1
)
WHERE u."role" = 'PATIENT' AND u."phone" IS NULL AND u."deletedAt" IS NULL
  AND EXISTS (SELECT 1 FROM "Appointment" a WHERE a."patientId" = u."id" AND a."guestPhone" LIKE '+92%');
