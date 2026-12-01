import prisma from "@/lib/prisma";
import { getKarachiDayBounds } from "@/lib/format";
import { normalizeStringList } from "@/lib/services/prescriptions";

export interface DoctorQueueItem {
    id: string;
    startTime: string;
    endTime: string;
    status: string;
    isEmergency: boolean;
    notes: string | null;
    followUpInstruction: string | null;
    patient: {
        id: string;
        name: string;
        phone: string | null;
        patientCode: number | null;
        medicalAlerts: string | null;
        allergies: string[];
        isNewPatient: boolean;
    } | null;
    treatment: { id: string; name: string; durationMin: number };
}

export async function loadDoctorDashboardData(userId: string) {
    const today = getKarachiDayBounds(0);
    const doctorRecord =
        (await prisma.doctor.findFirst({ where: { userId }, select: { id: true, name: true, pmdcReg: true } })) ||
        (await prisma.doctor.findFirst({ where: { isLead: true, isActive: true }, select: { id: true, name: true, pmdcReg: true } }));

    if (!doctorRecord) {
        return {
            doctor: null,
            counts: { waiting: 0, withDoctor: 0, completed: 0, pendingFollowUps: 0, overdueLabs: 0 },
            nextPatient: null,
            queue: [] as DoctorQueueItem[],
        };
    }

    const [appointments, overdueLabs] = await Promise.all([
        prisma.appointment.findMany({
            where: {
                doctorId: doctorRecord.id,
                startTime: { gte: today.startUtc, lte: today.endUtc },
                status: { notIn: ["CANCELLED", "Not_Visited"] },
            },
            select: {
                id: true,
                startTime: true,
                endTime: true,
                status: true,
                isEmergency: true,
                notes: true,
                followUpInstruction: true,
                treatment: { select: { id: true, name: true, durationMin: true } },
                patient: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        patientCode: true,
                        medicalAlerts: true,
                        allergies: true,
                        _count: { select: { appointments: true } },
                    },
                },
            },
            orderBy: { startTime: "asc" },
        }),
        prisma.labOrder.count({
            where: {
                doctorId: doctorRecord.id,
                status: { in: ["SENT", "IN_PROGRESS"] },
                expectedDate: { lt: today.startUtc },
            },
        }),
    ]);

    const queue: DoctorQueueItem[] = appointments.map((a) => ({
        id: a.id,
        startTime: a.startTime.toISOString(),
        endTime: a.endTime.toISOString(),
        status: a.status,
        isEmergency: a.isEmergency,
        notes: a.notes,
        followUpInstruction: a.followUpInstruction,
        treatment: a.treatment,
        patient: a.patient
            ? {
                  id: a.patient.id,
                  name: a.patient.name,
                  phone: a.patient.phone,
                  patientCode: a.patient.patientCode,
                  medicalAlerts: a.patient.medicalAlerts,
                  allergies: normalizeStringList(a.patient.allergies),
                  isNewPatient: a.patient._count.appointments <= 1,
              }
            : null,
    }));

    const waiting = queue.filter((a) => ["SCHEDULED", "RESCHEDULED", "ARRIVED"].includes(a.status)).length;
    const withDoctor = queue.filter((a) => a.status === "IN_PROGRESS").length;
    const completed = queue.filter((a) => a.status === "COMPLETED").length;
    const pendingFollowUps = queue.filter((a) => a.status === "COMPLETED" && !a.followUpInstruction).length;
    const nextPatient = queue.find((a) => a.status === "ARRIVED") || queue.find((a) => ["SCHEDULED", "RESCHEDULED"].includes(a.status)) || null;

    return {
        doctor: doctorRecord,
        counts: { waiting, withDoctor, completed, pendingFollowUps, overdueLabs },
        nextPatient,
        queue,
    };
}
