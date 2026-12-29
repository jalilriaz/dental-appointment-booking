import prisma from "@/lib/prisma";
import { diffDaysInKarachi, getKarachiBoundsForDateKey, shiftDateKey } from "@/lib/karachi-date";
import { buildPaginatedResult, normalizePageParams, paginateArray } from "@/lib/data/pagination";

export async function getAppointmentReport(startDateKey: string, endDateKey: string, doctorId?: string) {
    const startUtc = getKarachiBoundsForDateKey(startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(endDateKey).endUtc;
    const cleanDoctorId = doctorId && doctorId !== "all" ? doctorId : undefined;

    const appts = await prisma.appointment.findMany({
        where: {
            startTime: { gte: startUtc, lte: endUtc },
            ...(cleanDoctorId ? { doctorId: cleanDoctorId } : {}),
        },
        select: {
            id: true,
            startTime: true,
            status: true,
            bookedBy: true,
            doctorId: true,
            patientId: true,
            doctor: { select: { name: true } },
            treatment: { select: { name: true } },
            patient: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { startTime: "desc" },
    });

    const statusCounts: Record<string, number> = {};
    const sourceCounts: Record<string, number> = {};
    const treatmentCounts: Record<string, number> = {};
    const docMap = new Map<string, { doctorName: string; total: number; completed: number; missedOrCancelled: number; patients: Set<string> }>();

    for (const a of appts) {
        statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
        sourceCounts[a.bookedBy] = (sourceCounts[a.bookedBy] || 0) + 1;
        treatmentCounts[a.treatment.name] = (treatmentCounts[a.treatment.name] || 0) + 1;

        const docName = a.doctor?.name ?? "Unassigned";
        const docRow = docMap.get(docName) ?? { doctorName: docName, total: 0, completed: 0, missedOrCancelled: 0, patients: new Set() };
        docRow.total += 1;
        if (a.status === "COMPLETED") docRow.completed += 1;
        if (a.status === "CANCELLED" || a.status === "Not_Visited") docRow.missedOrCancelled += 1;
        docRow.patients.add(a.patientId);
        docMap.set(docName, docRow);
    }

    const appointments = appts.map((a) => ({
        id: a.id,
        startTime: a.startTime.toISOString(),
        status: a.status,
        bookedBy: a.bookedBy,
        doctorName: a.doctor?.name ?? "Unassigned",
        treatmentName: a.treatment.name,
        patientName: a.patient.name,
        patientPhone: a.patient.phone,
    }));

    return {
        startDateKey,
        endDateKey,
        total: appts.length,
        statusCounts: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        sourceCounts: Object.entries(sourceCounts).map(([source, count]) => ({ source, count })),
        topTreatments: Object.entries(treatmentCounts)
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10),
        doctorLoad: Array.from(docMap.values())
            .map((d) => ({
                doctorName: d.doctorName,
                total: d.total,
                completed: d.completed,
                missedOrCancelled: d.missedOrCancelled,
                uniquePatients: d.patients.size,
            }))
            .sort((a, b) => b.total - a.total),
        appointments,
        appointmentsPage: paginateArray(appointments, 1, 15),
    };
}

export async function getPaginatedAppointments(params: {
    startDateKey: string;
    endDateKey: string;
    doctorId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
}) {
    const startUtc = getKarachiBoundsForDateKey(params.startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(params.endDateKey).endUtc;
    const cleanDoctorId = params.doctorId && params.doctorId !== "all" ? params.doctorId : undefined;
    const cleanStatus = params.status && params.status !== "all" ? params.status : undefined;
    const search = params.search?.trim();
    const { page, pageSize } = normalizePageParams(params.page, params.pageSize);

    const where: Record<string, unknown> = {
        startTime: { gte: startUtc, lte: endUtc },
        ...(cleanDoctorId ? { doctorId: cleanDoctorId } : {}),
        ...(cleanStatus ? { status: cleanStatus } : {}),
        ...(search
            ? {
                  OR: [
                      { patient: { name: { contains: search, mode: "insensitive" } } },
                      { treatment: { name: { contains: search, mode: "insensitive" } } },
                      { doctor: { name: { contains: search, mode: "insensitive" } } },
                  ],
              }
            : {}),
    };

    const [total, rows] = await Promise.all([
        prisma.appointment.count({ where }),
        prisma.appointment.findMany({
            where,
            select: {
                id: true,
                startTime: true,
                status: true,
                bookedBy: true,
                doctor: { select: { name: true } },
                treatment: { select: { name: true } },
                patient: { select: { name: true, phone: true } },
            },
            orderBy: { startTime: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    const items = rows.map((a) => ({
        id: a.id,
        startTime: a.startTime.toISOString(),
        status: a.status,
        bookedBy: a.bookedBy,
        doctorName: a.doctor?.name ?? "Unassigned",
        treatmentName: a.treatment.name,
        patientName: a.patient.name,
        patientPhone: a.patient.phone,
    }));

    return buildPaginatedResult(items, total, page, pageSize);
}

export async function getRetentionReport(startDateKey: string, endDateKey: string) {
    const curStart = getKarachiBoundsForDateKey(startDateKey);
    const curEnd = getKarachiBoundsForDateKey(endDateKey);
    const periodDays = Math.max(1, diffDaysInKarachi(curStart.startUtc, curEnd.endUtc) + 1);
    const prevEndKey = shiftDateKey(startDateKey, -1);
    const prevStartKey = shiftDateKey(prevEndKey, -(periodDays - 1));
    const prevStart = getKarachiBoundsForDateKey(prevStartKey);
    const prevEnd = getKarachiBoundsForDateKey(prevEndKey);

    const now = new Date();
    const recallCutoff = new Date(now.getTime() - 180 * 86400000);

    const [prevCompleted, curCompleted, patientsWithCompleted] = await Promise.all([
        prisma.appointment.findMany({
            where: { status: "COMPLETED", startTime: { gte: prevStart.startUtc, lte: prevEnd.endUtc } },
            select: { patientId: true },
            distinct: ["patientId"],
        }),
        prisma.appointment.findMany({
            where: { status: "COMPLETED", startTime: { gte: curStart.startUtc, lte: curEnd.endUtc } },
            select: { patientId: true },
            distinct: ["patientId"],
        }),
        prisma.user.findMany({
            where: { role: "PATIENT", deletedAt: null },
            select: {
                id: true,
                name: true,
                phone: true,
                appointments: {
                    where: { status: { in: ["COMPLETED", "SCHEDULED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"] } },
                    select: { status: true, startTime: true, treatment: { select: { name: true } } },
                    orderBy: { startTime: "desc" },
                },
            },
        }),
    ]);

    const prevSet = new Set(prevCompleted.map((r) => r.patientId));
    const curSet = new Set(curCompleted.map((r) => r.patientId));
    let returnedCount = 0;
    for (const pid of prevSet) if (curSet.has(pid)) returnedCount += 1;

    const retentionRate = prevSet.size > 0 ? Math.round((returnedCount / prevSet.size) * 100) : null;

    const overdueRecall = patientsWithCompleted
        .map((p) => {
            const hasUpcoming = p.appointments.some((a) => a.status !== "COMPLETED" && a.startTime >= now);
            const lastCompleted = p.appointments.find((a) => a.status === "COMPLETED");
            if (hasUpcoming || !lastCompleted || lastCompleted.startTime > recallCutoff) return null;
            return {
                patientId: p.id,
                patientName: p.name,
                phone: p.phone,
                lastVisitDate: lastCompleted.startTime.toISOString(),
                lastTreatment: lastCompleted.treatment.name,
                daysSinceVisit: diffDaysInKarachi(lastCompleted.startTime, now),
            };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => b.daysSinceVisit - a.daysSinceVisit);

    return {
        startDateKey,
        endDateKey,
        prevStartKey,
        prevEndKey,
        previousCohortCount: prevSet.size,
        returnedCount,
        currentUniqueCount: curSet.size,
        retentionRate,
        overdueRecall,
        overduePage: paginateArray(overdueRecall, 1, 15),
    };
}
