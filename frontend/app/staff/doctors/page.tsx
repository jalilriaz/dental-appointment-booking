import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { getKarachiDateKey } from "@/lib/format";
import { getKarachiBoundsForDateKey } from "@/lib/karachi-date";
import StaffDoctorsClient from "./StaffDoctorsClient";

export const dynamic = "force-dynamic";

export default async function StaffDoctorsPage() {
    await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/doctors" });

    const todayKey = getKarachiDateKey(new Date());
    const { startUtc, endUtc } = getKarachiBoundsForDateKey(todayKey);

    const [doctorsRaw, todayAppts] = await Promise.all([
        prisma.doctor.findMany({
            where: { isActive: true },
            include: { _count: { select: { appointments: true } } },
            orderBy: [{ isLead: "desc" }, { name: "asc" }],
        }),
        prisma.appointment.findMany({
            where: { startTime: { gte: startUtc, lte: endUtc }, status: { not: "CANCELLED" } },
            select: { doctorId: true },
        }),
    ]);

    const initialTodayCounts: Record<string, number> = {};
    for (const a of todayAppts) {
        if (a.doctorId) initialTodayCounts[a.doctorId] = (initialTodayCounts[a.doctorId] || 0) + 1;
    }

    const initialDoctors = doctorsRaw.map((d) => ({
        ...d,
        unavailableFrom: d.unavailableFrom ? d.unavailableFrom.toISOString() : null,
        unavailableTo: d.unavailableTo ? d.unavailableTo.toISOString() : null,
    }));

    return <StaffDoctorsClient initialDoctors={initialDoctors} initialTodayCounts={initialTodayCounts} />;
}
