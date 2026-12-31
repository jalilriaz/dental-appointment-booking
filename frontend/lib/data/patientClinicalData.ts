import prisma from "@/lib/prisma";
import type { AppRole } from "@/lib/auth/permissions";
import { getClinicProfile } from "@/lib/data/clinic";
import { normalizeStringList } from "@/lib/services/prescriptions";
import type {
    BeforeAfterRow,
    ClinicHeaderInfo,
    ConsentFormRow,
    PatientFileRow,
    PrescriptionEntryRow,
    PrescriptionRow,
} from "@/features/patient-data/types";

export interface PatientClinicalBundle {
    files: PatientFileRow[];
    consents: ConsentFormRow[];
    beforeAfterPhotos: BeforeAfterRow[];
    prescriptions: PrescriptionRow[];
    clinicInfo: ClinicHeaderInfo;
}

export async function loadPatientProfileBundle(patientId: string, role: AppRole) {
    const isDoctor = role === "DOCTOR";
    const canViewMedia = role === "ADMIN" || isDoctor;
    const [patient, treatments, clinic, filesRaw, consentsRaw, photosRaw, rxRaw] = await Promise.all([
        // The result reaches client components: select columns, never the whole User row.
        prisma.user.findFirst({
            where: { id: patientId, role: "PATIENT" },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                patientCode: true,
                noShowCount: true,
                isActive: true,
                deletedAt: true,
                createdAt: true,
                dateOfBirth: true,
                gender: true,
                address: true,
                medicalAlerts: true,
                allergies: true,
                medications: true,
                recallOptOut: true,
                primaryDoctorId: true,
                appointments: {
                    include: {
                        treatment: {
                            select: {
                                id: true,
                                name: true,
                                durationMin: true,
                                isMultiSession: true,
                                ...(!isDoctor ? { price: true } : {}),
                            },
                        },
                        doctor: { select: { id: true, name: true } },
                        clinicalNotes: { orderBy: { createdAt: "desc" } },
                        ...(!isDoctor ? { payments: { orderBy: { date: "desc" as const } } } : {}),
                        labOrders: {
                            select: {
                                id: true,
                                workType: true,
                                status: true,
                                toothNumbers: true,
                                shade: true,
                            },
                            orderBy: { createdAt: "desc" },
                        },
                    },
                    orderBy: { startTime: "desc" },
                },
                patientTreatments: {
                    include: {
                        treatment: {
                            select: {
                                id: true,
                                name: true,
                                description: true,
                                durationMin: true,
                                isMultiSession: true,
                                ...(!isDoctor ? { price: true } : {}),
                            },
                        },
                        ...(!isDoctor ? { payments: { orderBy: { date: "desc" as const } } } : {}),
                        appointments: { include: { treatment: { select: { name: true } } }, orderBy: { startTime: "asc" } },
                    },
                    orderBy: { startDate: "desc" },
                },
            },
        }),
        prisma.treatment.findMany({
            where: { isActive: true, deletedAt: null },
            select: { id: true, name: true, durationMin: true, ...(!isDoctor ? { price: true } : {}) },
            orderBy: { name: "asc" },
        }),
        getClinicProfile(),
        canViewMedia
            ? prisma.patientFile.findMany({
                  where: { patientId, deletedAt: null },
                  include: { uploadedBy: { select: { name: true } } },
                  orderBy: { createdAt: "desc" },
                  take: 100,
              })
            : Promise.resolve([]),
        !isDoctor
            ? prisma.consentForm.findMany({
                  where: { patientId },
                  include: { createdBy: { select: { name: true } } },
                  orderBy: { signedAt: "desc" },
                  take: 100,
              })
            : Promise.resolve([]),
        canViewMedia
            ? prisma.beforeAfterPhoto.findMany({
                  where: { patientId },
                  include: { treatment: { select: { name: true } } },
                  orderBy: { createdAt: "desc" },
                  take: 50,
              })
            : Promise.resolve([]),
        prisma.prescription.findMany({
            where: { patientId },
            orderBy: { createdAt: "desc" },
            take: 100,
        }),
    ]);

    if (!patient) return null;

    const clinicalBundle: PatientClinicalBundle = {
        files: filesRaw.map((f) => ({
            id: f.id,
            fileType: f.fileType,
            title: f.title,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            notes: f.notes,
            createdAt: f.createdAt.toISOString(),
            uploadedBy: f.uploadedBy ? { name: f.uploadedBy.name || "Staff" } : null,
        })),
        consents: consentsRaw.map((c) => ({
            id: c.id,
            title: c.title,
            procedureName: c.procedureName,
            content: c.content,
            version: c.version,
            supersededById: c.supersededById,
            signatureData: c.signatureData,
            signedByName: c.signedByName,
            signedAt: c.signedAt.toISOString(),
            witnessName: c.witnessName,
            createdBy: c.createdBy ? { name: c.createdBy.name || "Staff" } : null,
        })),
        beforeAfterPhotos: photosRaw.map((p) => ({
            id: p.id,
            title: p.title,
            treatmentId: p.treatmentId,
            notes: p.notes,
            hasConsent: p.hasConsent,
            showOnWeb: p.showOnWeb,
            takenAt: p.takenAt.toISOString(),
            treatment: p.treatment,
        })),
        prescriptions: rxRaw.map((rx) => ({
            id: rx.id,
            doctorName: rx.doctorName,
            doctorPmdc: rx.doctorPmdc,
            entries: Array.isArray(rx.entries) ? (rx.entries as unknown as PrescriptionEntryRow[]) : [],
            allergyWarnings: normalizeStringList(rx.allergyWarnings),
            notes: rx.notes,
            createdAt: rx.createdAt.toISOString(),
        })),
        clinicInfo: {
            clinicName: clinic.clinicName,
            clinicAddress: clinic.clinicAddress,
            phone: clinic.mobilePhone || clinic.landlinePhone || "",
            doctorName: clinic.doctor.name,
            doctorPmdc: clinic.pmdcRegNumber,
        },
    };

    const fallbackGuestPhone = patient.appointments.find((a) => a.guestPhone)?.guestPhone || null;

    const fullPatient = {
        ...patient,
        phone: patient.phone || fallbackGuestPhone,
        allergies: normalizeStringList(patient.allergies),
        medications: normalizeStringList(patient.medications),
    };

    const sanitizedPatient = isDoctor
        ? ({
              ...fullPatient,
              appointments: fullPatient.appointments.map(({ price: _p, discount: _d, amountPaid: _a, plannedFee: _pf, ...apt }) => apt),
              patientTreatments: fullPatient.patientTreatments.map(({ totalCost: _tc, financialStatus: _fs, ...pt }) => pt),
          } as unknown as typeof fullPatient)
        : fullPatient;

    return {
        patient: sanitizedPatient,
        treatments: treatments as Array<{ id: string; name: string; durationMin: number; price: number }>,
        clinicalBundle,
    };
}
