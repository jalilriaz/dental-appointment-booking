import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import DoctorPatientsClient from "@/features/doctor/DoctorPatientsClient";

export const dynamic = "force-dynamic";

export default async function DoctorPatientsPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/patients" });
    if (!user.doctorId) redirect("/login");

    const [doctor, patients] = await Promise.all([
        prisma.doctor.findUnique({ where: { id: user.doctorId }, select: { name: true } }),
        prisma.user.findMany({
            where: {
                role: "PATIENT",
                deletedAt: null,
                OR: [
                    { primaryDoctorId: user.doctorId },
                    { appointments: { some: { doctorId: user.doctorId } } },
                ],
            },
            select: {
                id: true,
                name: true,
                phone: true,
                patientCode: true,
                medicalAlerts: true,
                _count: { select: { appointments: true } },
                appointments: {
                    where: { doctorId: user.doctorId },
                    select: { startTime: true },
                    orderBy: { startTime: "desc" },
                    take: 1,
                },
            },
            orderBy: { createdAt: "desc" },
            take: 500,
        }),
    ]);

    const serialized = patients.map((p) => ({
        id: p.id,
        name: p.name,
        phone: p.phone,
        patientCode: p.patientCode,
        medicalAlerts: p.medicalAlerts,
        appointmentCount: p._count.appointments,
        lastVisit: p.appointments[0]?.startTime.toISOString() || null,
    }));

    return (
        <DoctorPatientsClient
            patients={serialized}
            doctorId={user.doctorId}
            doctorName={doctor?.name || "Your Schedule"}
        />
    );
}
