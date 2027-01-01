import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { getKarachiDayBoundaries, getKarachiTodayStr } from "@/lib/timezone";
import { expirePastAppointments } from "@/lib/appointment-status";
import DoctorDashboardClient from "@/features/doctor/DoctorDashboardClient";

export const dynamic = "force-dynamic";

export default async function DoctorDashboardPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor" });
    if (!user.doctorId) redirect("/login");

    await expirePastAppointments();

    const todayStr = getKarachiTodayStr();
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(todayStr);

    const [doctor, todayAppointments, totalPatients] = await Promise.all([
        prisma.doctor.findUnique({ where: { id: user.doctorId }, select: { name: true, isActive: true } }),
        prisma.appointment.findMany({
            where: {
                doctorId: user.doctorId,
                startTime: { gte: startOfDay, lte: endOfDay },
                status: { not: "CANCELLED" },
            },
            include: {
                patient: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        patientCode: true,
                        medicalAlerts: true,
                        allergies: true,
                        medications: true,
                    },
                },
                treatment: { select: { id: true, name: true, durationMin: true, isMultiSession: true } },
                clinicalNotes: {
                    orderBy: { createdAt: "desc" },
                    take: 1,
                },
                patientTreatment: {
                    select: { id: true, clinicalStatus: true },
                },
            },
            orderBy: { startTime: "asc" },
        }),
        prisma.user.count({
            where: {
                role: "PATIENT",
                deletedAt: null,
                OR: [
                    { primaryDoctorId: user.doctorId },
                    { appointments: { some: { doctorId: user.doctorId } } },
                ],
            },
        }),
    ]);

    if (!doctor || !doctor.isActive) redirect("/login");

    const serialized = todayAppointments.map((a) => ({
        id: a.id,
        startTime: a.startTime.toISOString(),
        endTime: a.endTime.toISOString(),
        status: a.status,
        notes: a.notes,
        guestPhone: a.guestPhone,
        patient: {
            id: a.patient.id,
            name: a.patient.name,
            phone: a.patient.phone || a.guestPhone || null,
            patientCode: a.patient.patientCode,
            medicalAlerts: a.patient.medicalAlerts,
            allergies: Array.isArray(a.patient.allergies) ? (a.patient.allergies as string[]) : null,
            medications: Array.isArray(a.patient.medications) ? (a.patient.medications as string[]) : null,
        },
        treatment: a.treatment,
        patientTreatment: a.patientTreatment,
        latestNote: a.clinicalNotes[0]
            ? {
                  id: a.clinicalNotes[0].id,
                  diagnosis: a.clinicalNotes[0].diagnosis,
                  treatmentDone: a.clinicalNotes[0].treatmentDone,
                  prescription: a.clinicalNotes[0].prescription,
                  remarks: a.clinicalNotes[0].remarks,
                  odontogramData: a.clinicalNotes[0].odontogramData as Record<string, unknown> | null,
                  createdAt: a.clinicalNotes[0].createdAt.toISOString(),
                  updatedAt: a.clinicalNotes[0].updatedAt.toISOString(),
              }
            : null,
    }));

    const completedToday = serialized.filter((a) => a.status === "COMPLETED").length;
    const remainingToday = serialized.filter((a) => !["COMPLETED", "Not_Visited"].includes(a.status)).length;

    return (
        <DoctorDashboardClient
            doctorId={user.doctorId}
            doctorName={doctor.name}
            todayAppointments={serialized}
            stats={{
                totalToday: serialized.length,
                completedToday,
                remainingToday,
                totalPatients,
            }}
        />
    );
}
