import prisma from "@/lib/prisma";
import { listLabOrders } from "@/lib/services/labOrders";
import { listWaitlistEntries } from "@/lib/services/waitlist";
import type { LabOrderRow, LabPatientOption, WaitlistRow } from "@/features/polish/types";

const LAB_ELIGIBLE_KEYWORDS = [
    "implant",
    "crown",
    "bridge",
    "veneer",
    "lumineer",
    "rct",
    "root canal",
    "braces",
    "aligner",
    "denture",
    "prosthetic",
    "retainer",
    "inlay",
    "onlay",
];

function isLabRelevantTreatment(name?: string | null): boolean {
    if (!name) return false;
    const lower = name.toLowerCase();
    return LAB_ELIGIBLE_KEYWORDS.some((kw) => lower.includes(kw));
}

export async function loadLabOrdersBundle(
    role: "ADMIN" | "STAFF" | "DOCTOR",
    doctorId?: string
) {
    const isDoctor = role === "DOCTOR";

    const [ordersRaw, patientsRaw, doctors] = await Promise.all([
        listLabOrders("ALL", isDoctor ? doctorId : undefined),
        prisma.user.findMany({
            where:
                isDoctor && doctorId
                    ? {
                          role: "PATIENT",
                          deletedAt: null,
                          OR: [
                              { primaryDoctorId: doctorId },
                              { appointments: { some: { doctorId } } },
                          ],
                      }
                    : { role: "PATIENT", deletedAt: null },
            select: {
                id: true,
                name: true,
                phone: true,
                patientCode: true,
                patientTreatments: {
                    where: { clinicalStatus: "IN_PROGRESS" },
                    orderBy: { updatedAt: "desc" },
                    take: 3,
                    select: {
                        id: true,
                        totalSessions: true,
                        treatment: { select: { name: true } },
                        appointments: {
                            where: { status: { notIn: ["CANCELLED"] } },
                            orderBy: { startTime: "desc" },
                            take: 1,
                            select: { id: true },
                        },
                    },
                },
                appointments: {
                    where: {
                        status: { notIn: ["CANCELLED"] },
                        ...(isDoctor && doctorId ? { doctorId } : {}),
                    },
                    orderBy: { startTime: "desc" },
                    take: 5,
                    select: {
                        id: true,
                        status: true,
                        treatment: { select: { name: true } },
                    },
                },
            },
            orderBy: { name: "asc" },
            take: 300,
        }),
        isDoctor
            ? Promise.resolve([])
            : prisma.doctor.findMany({
                  where: { isActive: true },
                  select: { id: true, name: true },
                  orderBy: [{ isLead: "desc" }, { name: "asc" }],
              }),
    ]);

    const patients: LabPatientOption[] = patientsRaw
        .map((p) => {
            const ongoingLabPlan = p.patientTreatments.find((pt) =>
                isLabRelevantTreatment(pt.treatment?.name)
            );
            const anyOngoingPlan = ongoingLabPlan || p.patientTreatments[0] || null;

            const recentLabAppt = p.appointments.find((a) =>
                isLabRelevantTreatment(a.treatment?.name)
            );
            const latestAppt = recentLabAppt || p.appointments[0] || null;

            const isLabEligible = Boolean(ongoingLabPlan || recentLabAppt);

            let activeTreatmentSummary: string | null = null;
            let latestTreatmentName: string | null = null;
            let latestAppointmentId: string | null = null;

            if (ongoingLabPlan) {
                latestTreatmentName = ongoingLabPlan.treatment.name;
                activeTreatmentSummary = `${ongoingLabPlan.treatment.name} · Ongoing`;
                latestAppointmentId =
                    ongoingLabPlan.appointments[0]?.id || latestAppt?.id || null;
            } else if (recentLabAppt) {
                latestTreatmentName = recentLabAppt.treatment.name;
                activeTreatmentSummary = recentLabAppt.treatment.name;
                latestAppointmentId = recentLabAppt.id;
            } else if (anyOngoingPlan) {
                latestTreatmentName = anyOngoingPlan.treatment.name;
                activeTreatmentSummary = `${anyOngoingPlan.treatment.name} · Ongoing`;
                latestAppointmentId =
                    anyOngoingPlan.appointments[0]?.id || latestAppt?.id || null;
            } else if (latestAppt) {
                latestTreatmentName = latestAppt.treatment.name;
                activeTreatmentSummary = latestAppt.treatment.name;
                latestAppointmentId = latestAppt.id;
            }

            return {
                id: p.id,
                name: p.name,
                phone: p.phone,
                patientCode: p.patientCode,
                isLabEligible,
                activeTreatmentSummary,
                latestTreatmentName,
                latestAppointmentId,
            };
        })
        .sort((a, b) => {
            if (Boolean(a.isLabEligible) !== Boolean(b.isLabEligible)) {
                return a.isLabEligible ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
        });

    const orders: LabOrderRow[] = ordersRaw.map((o) => ({
        id: o.id,
        patientId: o.patientId,
        patientName: o.patient?.name || "Patient",
        patientPhone: o.patient?.phone || null,
        patientCode: o.patient?.patientCode ?? null,
        doctorId: o.doctorId || null,
        doctorName: o.doctor?.name || null,
        appointmentId: o.appointmentId || null,
        linkedTreatmentName: o.appointment?.treatment?.name || null,
        labName: o.labName,
        workType: o.workType,
        toothNumbers: o.toothNumbers,
        shade: o.shade,
        cost: isDoctor ? 0 : o.cost,
        status: o.status,
        sentDate: o.sentDate.toISOString(),
        expectedDate: o.expectedDate ? o.expectedDate.toISOString() : null,
        receivedDate: o.receivedDate ? o.receivedDate.toISOString() : null,
        deliveredDate: o.deliveredDate ? o.deliveredDate.toISOString() : null,
        notes: o.notes,
    }));

    return { orders, patients, doctors };
}

export async function loadWaitlistBundle() {
    const [entriesRaw, treatments] = await Promise.all([
        listWaitlistEntries("ALL"),
        prisma.treatment.findMany({
            where: { isActive: true, deletedAt: null },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
        }),
    ]);

    const entries: WaitlistRow[] = entriesRaw.map((e) => ({
        id: e.id,
        patientId: e.patientId,
        patientName: e.patientName,
        patientPhone: e.patientPhone,
        treatmentId: e.treatmentId,
        treatmentName: e.treatment?.name || null,
        preferredDate: e.preferredDate.toISOString(),
        preferredTimeSlot: e.preferredTimeSlot,
        status: e.status,
        notes: e.notes,
        notifiedAt: e.notifiedAt ? e.notifiedAt.toISOString() : null,
    }));

    return { entries, treatments };
}
