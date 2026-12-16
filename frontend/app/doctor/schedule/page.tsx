import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import DoctorScheduleClient from "@/features/doctor/DoctorScheduleClient";

export const dynamic = "force-dynamic";

export default async function DoctorSchedulePage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/schedule" });
    if (!user.doctorId) redirect("/login");

    const [doctor, leaveRequests] = await Promise.all([
        prisma.doctor.findUnique({
            where: { id: user.doctorId },
            select: {
                name: true,
                workingDays: true,
                workStart: true,
                workEnd: true,
                breakStart: true,
                breakEnd: true,
                unavailableFrom: true,
                unavailableTo: true,
                unavailableReason: true,
            },
        }),
        prisma.doctorLeaveRequest.findMany({
            where: { doctorId: user.doctorId },
            orderBy: { createdAt: "desc" },
            take: 30,
        }),
    ]);

    if (!doctor) redirect("/login");

    return (
        <DoctorScheduleClient
            doctor={{
                ...doctor,
                unavailableFrom: doctor.unavailableFrom?.toISOString() || null,
                unavailableTo: doctor.unavailableTo?.toISOString() || null,
            }}
            initialLeaves={leaveRequests.map((l) => ({
                id: l.id,
                startDate: l.startDate.toISOString(),
                endDate: l.endDate.toISOString(),
                reason: l.reason,
                status: l.status,
                createdAt: l.createdAt.toISOString(),
            }))}
        />
    );
}
