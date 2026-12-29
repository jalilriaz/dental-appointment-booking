import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { expirePastAppointments } from "@/lib/appointment-status";
import { getKarachiDateKey } from "@/lib/format";
import DoctorCalendarClient, { type DoctorCalendarItem } from "@/features/doctor/DoctorCalendarClient";

export const dynamic = "force-dynamic";

export default async function DoctorCalendarPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/calendar" });
    if (!user.doctorId) redirect("/login");

    await expirePastAppointments();

    const appointments = await prisma.appointment.findMany({
        where: {
            doctorId: user.doctorId,
            startTime: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
        include: {
            patient: { select: { id: true, name: true, patientCode: true } },
            treatment: { select: { name: true, durationMin: true } },
        },
        orderBy: { startTime: "asc" },
        take: 150,
    });

    const items: DoctorCalendarItem[] = appointments.map((apt) => ({
        id: apt.id,
        dateKey: getKarachiDateKey(apt.startTime),
        startTime: apt.startTime.toISOString(),
        status: apt.status,
        patientId: apt.patient.id,
        patientName: apt.patient.name,
        patientCode: apt.patient.patientCode,
        treatmentName: apt.treatment.name,
        durationMin: apt.treatment.durationMin,
    }));

    return <DoctorCalendarClient items={items} />;
}
