import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { getKarachiDayBoundaries, getKarachiTodayStr } from "@/lib/timezone";
import DoctorDashboardClient from "@/features/doctor/DoctorDashboardClient";

export const dynamic = "force-dynamic";

export default async function DoctorDashboardPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor" });
    if (!user.doctorId) redirect("/login");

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
                patient: { select: { id: true, name: true, phone: true, patientCode: true, medicalAlerts: true } },
                treatment: { select: { name: true, durationMin: true } },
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
        patient: a.patient,
        treatment: a.treatment,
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
