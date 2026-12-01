-- Phase 6 Step 1 (Part B): Backfill owner [DOCTOR, ADMIN], staff [STAFF], Doctor.userId link, DoctorTreatment assignments, and NULL doctorId links.
-- Rollback note: UPDATE "Doctor" SET "userId" = NULL WHERE "id" = 'doc-sheriyaar'; UPDATE "User" SET "roles" = ARRAY[]::"Role"[] WHERE "role" IN ('ADMIN', 'STAFF'); DELETE FROM "DoctorTreatment" WHERE "doctorId" = 'doc-sheriyaar'; (nullable doctorId backfills may remain or be nulled).

-- 1. Backfill User.roles for ADMIN (owner -> DOCTOR + ADMIN) and STAFF -> STAFF; leave PATIENT unchanged
UPDATE "User"
SET "roles" = ARRAY['DOCTOR', 'ADMIN']::"Role"[]
WHERE "role" = 'ADMIN' AND "deletedAt" IS NULL;

UPDATE "User"
SET "roles" = ARRAY['STAFF']::"Role"[]
WHERE "role" = 'STAFF' AND "deletedAt" IS NULL;

-- 2. Link lead doctor doc-sheriyaar to the owner ADMIN user (if unlinked)
UPDATE "Doctor" d
SET "userId" = u."id"
FROM (
    SELECT "id" FROM "User"
    WHERE "role" = 'ADMIN' AND "isActive" = true AND "deletedAt" IS NULL
    ORDER BY "createdAt" ASC
    LIMIT 1
) u
WHERE d."id" = 'doc-sheriyaar' AND d."userId" IS NULL;

-- 3. Assign every existing Treatment to doc-sheriyaar
INSERT INTO "DoctorTreatment" ("id", "doctorId", "treatmentId", "createdAt")
SELECT md5('doc-sheriyaar:' || t."id")::text, 'doc-sheriyaar', t."id", NOW()
FROM "Treatment" t
WHERE EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar')
ON CONFLICT ("doctorId", "treatmentId") DO NOTHING;

-- 4. Backfill NULL Appointment.doctorId to doc-sheriyaar
UPDATE "Appointment"
SET "doctorId" = 'doc-sheriyaar'
WHERE "doctorId" IS NULL AND EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar');

-- 5. Backfill ClinicalNote, Prescription, LabOrder, PatientTreatment, WaitlistEntry doctorId
UPDATE "ClinicalNote" cn
SET "doctorId" = COALESCE(a."doctorId", 'doc-sheriyaar')
FROM "Appointment" a
WHERE cn."appointmentId" = a."id" AND cn."doctorId" IS NULL;

UPDATE "Prescription" pr
SET "doctorId" = COALESCE(a."doctorId", 'doc-sheriyaar')
FROM "Appointment" a
WHERE pr."appointmentId" = a."id" AND pr."doctorId" IS NULL;
UPDATE "Prescription"
SET "doctorId" = 'doc-sheriyaar'
WHERE "doctorId" IS NULL AND EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar');

UPDATE "LabOrder" lo
SET "doctorId" = COALESCE(a."doctorId", 'doc-sheriyaar')
FROM "Appointment" a
WHERE lo."appointmentId" = a."id" AND lo."doctorId" IS NULL;
UPDATE "LabOrder"
SET "doctorId" = 'doc-sheriyaar'
WHERE "doctorId" IS NULL AND EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar');

UPDATE "PatientTreatment" pt
SET "doctorId" = COALESCE(
    (SELECT a."doctorId" FROM "Appointment" a WHERE a."patientTreatmentId" = pt."id" AND a."doctorId" IS NOT NULL ORDER BY a."startTime" ASC LIMIT 1),
    'doc-sheriyaar'
)
WHERE pt."doctorId" IS NULL AND EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar');

UPDATE "WaitlistEntry"
SET "doctorId" = 'doc-sheriyaar'
WHERE "doctorId" IS NULL AND EXISTS (SELECT 1 FROM "Doctor" d WHERE d."id" = 'doc-sheriyaar');
