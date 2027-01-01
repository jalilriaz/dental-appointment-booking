import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { formatKarachiDate, formatKarachiTime } from "@/lib/format";
import { dispatchClinicNotification } from "@/lib/services/notifications";

function toDateOnly(dt: Date | null): string {
    // Leave starts at Karachi midnight, which is still the previous day in UTC
    return dt ? dt.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" }) : "";
}

const leadFirst = [{ isLead: "desc" as const }, { createdAt: "asc" as const }];

export async function getDoctorAvailabilityWithAffected(doctorId?: string | null) {
    const now = new Date();
    const [doctors, doctor] = await Promise.all([
        prisma.doctor.findMany({ select: { id: true, name: true }, orderBy: leadFirst }),
        prisma.doctor.findFirst({
            where: doctorId ? { id: doctorId } : {},
            orderBy: leadFirst,
            include: {
                leaveRequests: { where: { status: "APPROVED", endDate: { gte: now } }, orderBy: { startDate: "asc" } },
            },
        }),
    ]);
    if (!doctor) return { doctor: null, affectedAppointments: [] };

    const ranges = doctor.leaveRequests.map((l) => ({ from: l.startDate, to: l.endDate }));
    if (doctor.unavailableFrom && doctor.unavailableTo) {
        ranges.push({ from: doctor.unavailableFrom, to: doctor.unavailableTo });
    }

    const summary = {
        id: doctor.id,
        name: doctor.name,
        isActive: doctor.isActive,
        unavailableFrom: toDateOnly(doctor.unavailableFrom),
        unavailableTo: toDateOnly(doctor.unavailableTo),
        unavailableReason: doctor.unavailableReason || "",
        approvedLeave: doctor.leaveRequests.map((l) => ({
            from: toDateOnly(l.startDate),
            to: toDateOnly(l.endDate),
        })),
        doctors,
    };
    if (doctor.isActive && ranges.length === 0) return { doctor: summary, affectedAppointments: [] };

    const affected = await prisma.appointment.findMany({
        where: {
            doctorId: doctor.id,
            status: { in: ["SCHEDULED", "RESCHEDULED"] },
            startTime: { gte: now },
            // An inactive doctor affects every upcoming visit
            ...(doctor.isActive ? { OR: ranges.map((r) => ({ startTime: { gte: r.from, lte: r.to } })) } : {}),
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, email: true } },
            treatment: { select: { name: true } },
        },
        orderBy: { startTime: "asc" },
        take: 100,
    });

    return {
        doctor: summary,
        affectedAppointments: affected.map((a) => ({
            id: a.id,
            startTime: a.startTime.toISOString(),
            patientName: a.patient?.name || "Patient",
            patientPhone: a.patient?.phone || null,
            patientEmail: a.patient?.email || null,
            treatmentName: a.treatment.name,
        })),
    };
}

export async function updateDoctorLeave(
    input: { doctorId?: string | null; isActive: boolean; unavailableFrom?: string | null; unavailableTo?: string | null; unavailableReason?: string | null },
    actorUserId: string
) {
    const doctor = await prisma.doctor.findFirst({
        where: input.doctorId ? { id: input.doctorId } : {},
        orderBy: leadFirst,
    });
    if (!doctor) throw new Error("Doctor profile not found.");

    const fromDate = input.unavailableFrom ? new Date(`${input.unavailableFrom}T00:00:00+05:00`) : null;
    const toDate = input.unavailableTo ? new Date(`${input.unavailableTo}T23:59:59+05:00`) : null;

    if (fromDate && toDate && fromDate > toDate) {
        throw new Error("Unavailable 'to' date must be on or after the 'from' date.");
    }

    await prisma.doctor.update({
        where: { id: doctor.id },
        data: {
            isActive: input.isActive,
            unavailableFrom: fromDate,
            unavailableTo: toDate,
            unavailableReason: input.unavailableReason?.trim() || null,
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        action: "UPDATE_DOCTOR_AVAILABILITY",
        entity: "Doctor",
        entityId: doctor.id,
        details: {
            isActive: input.isActive,
            unavailableFrom: input.unavailableFrom || null,
            unavailableTo: input.unavailableTo || null,
        },
    });

    return getDoctorAvailabilityWithAffected(doctor.id);
}

export async function notifyAffectedLeavePatients(actorUserId: string, doctorId?: string | null) {
    const data = await getDoctorAvailabilityWithAffected(doctorId);
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const apt of data.affectedAppointments) {
        const res = await dispatchClinicNotification({
            appointmentId: apt.id,
            channel: "WHATSAPP",
            recipient: apt.patientPhone,
            templateKey: "doctor_leave",
            vars: {
                patient_name: apt.patientName,
                date: formatKarachiDate(apt.startTime, "short"),
                time: formatKarachiTime(apt.startTime),
                treatment: apt.treatmentName,
            },
            n8nEvent: "DOCTOR_LEAVE_NOTICE",
        });
        if (res.status === "SENT") sent += 1;
        else if (res.status === "FAILED") failed += 1;
        else skipped += 1;
    }

    await logFrontendAudit({
        userId: actorUserId,
        action: "NOTIFY_AFFECTED_PATIENTS",
        entity: "Doctor",
        entityId: data.doctor?.id || undefined,
        details: { total: data.affectedAppointments.length, sent, failed, skipped },
    });

    return { total: data.affectedAppointments.length, sent, failed, skipped };
}
