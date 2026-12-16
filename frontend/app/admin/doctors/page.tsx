import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import DoctorsAdminPanel from "@/features/operations/DoctorsAdminPanel";

export const dynamic = "force-dynamic";

export default async function AdminDoctorsPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/doctors" });

    const now = new Date();
    const [doctors, treatments, upcomingCounts, leaveRequests] = await Promise.all([
        prisma.doctor.findMany({
            orderBy: [{ isActive: "desc" }, { isLead: "desc" }, { createdAt: "asc" }],
            include: {
                user: { select: { id: true, email: true, phone: true, isActive: true, mustChangePassword: true } },
                assignedServices: { select: { treatmentId: true } },
                _count: { select: { appointments: true, primaryPatients: true } },
            },
        }),
        prisma.treatment.findMany({
            where: { deletedAt: null, isActive: true },
            select: { id: true, name: true, category: true },
            orderBy: { name: "asc" },
        }),
        prisma.appointment.groupBy({
            by: ["doctorId"],
            where: {
                doctorId: { not: null },
                startTime: { gt: now },
                status: { in: ["SCHEDULED", "RESCHEDULED", "ARRIVED"] },
            },
            _count: { _all: true },
        }),
        prisma.doctorLeaveRequest.findMany({
            include: { doctor: { select: { id: true, name: true, specialty: true } } },
            orderBy: [{ status: "asc" }, { createdAt: "desc" }],
            take: 50,
        }),
    ]);

    const upcomingMap = new Map<string, number>();
    for (const row of upcomingCounts) {
        if (row.doctorId) upcomingMap.set(row.doctorId, row._count._all);
    }

    const formatted = doctors.map((d) => ({
        ...d,
        assignedServiceIds: d.assignedServices.map((s) => s.treatmentId),
        upcomingAppointmentsCount: upcomingMap.get(d.id) ?? 0,
    }));

    return (
        <DoctorsAdminPanel
            initialDoctors={formatted}
            treatments={treatments}
            initialLeaveRequests={leaveRequests.map((l) => ({
                id: l.id,
                doctorName: l.doctor.name,
                specialty: l.doctor.specialty,
                startDate: l.startDate.toISOString(),
                endDate: l.endDate.toISOString(),
                reason: l.reason,
                status: l.status,
            }))}
        />
    );
}
