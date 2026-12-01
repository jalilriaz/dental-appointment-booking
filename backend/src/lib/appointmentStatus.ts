import prisma from "./prisma";
import { logAudit } from "./audit";
import { deleteCalendarEvent, updateCalendarEvent } from "./googleCalendar";
import { authorizeRoles, type AppRole, type ResolvedAuthUser } from "./permissions";

const VALID_STATUSES = [
    "SCHEDULED", "ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "Not_Visited", "RESCHEDULED",
] as const;

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
    SCHEDULED: ["ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "Not_Visited", "RESCHEDULED"],
    RESCHEDULED: ["ARRIVED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "Not_Visited", "RESCHEDULED"],
    ARRIVED: ["IN_PROGRESS", "COMPLETED", "CANCELLED", "Not_Visited", "SCHEDULED"],
    IN_PROGRESS: ["COMPLETED", "CANCELLED", "Not_Visited"],
    COMPLETED: ["COMPLETED"],
    CANCELLED: ["SCHEDULED"],
    Not_Visited: ["SCHEDULED", "RESCHEDULED"],
};

export interface TransitionRequest {
    appointmentId: string;
    status: string;
    actor: ResolvedAuthUser;
    reason?: string;
    amountPaid?: number;
    price?: number;
    discount?: number;
    ipAddress?: string;
}

export async function transitionAppointmentStatusBackend(req: TransitionRequest): Promise<
    | { ok: true; appointment: any; message: string }
    | { ok: false; status: 400 | 403 | 404; error: string }
> {
    if (!req.status || !VALID_STATUSES.includes(req.status as any)) {
        return { ok: false, status: 400, error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` };
    }

    const existing = await prisma.appointment.findUnique({
        where: { id: req.appointmentId },
        select: { status: true, patientId: true, startTime: true, endTime: true },
    });
    if (!existing) return { ok: false, status: 404, error: "Appointment not found" };

    const allowed = ALLOWED_TRANSITIONS[existing.status] || [];
    if (req.status !== existing.status && !allowed.includes(req.status)) {
        return { ok: false, status: 400, error: `Cannot transition appointment from ${existing.status} to ${req.status}` };
    }

    const isDoctor = authorizeRoles(req.actor, ["DOCTOR"]).allowed;
    const isAdmin = authorizeRoles(req.actor, ["ADMIN"]).allowed;
    const isStaff = authorizeRoles(req.actor, ["STAFF"]).allowed;

    if (req.status === "IN_PROGRESS" && !isDoctor) {
        return { ok: false, status: 403, error: "Only the doctor can mark a visit as With doctor." };
    }

    let completedByStaff = false;
    let completionReason: string | undefined;

    if (req.status === "COMPLETED") {
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        if (existing.startTime > todayEnd) {
            return { ok: false, status: 400, error: "Cannot check out a future appointment. Please book a new appointment for today instead." };
        }
        if (isStaff && !isDoctor && !isAdmin) {
            const settings = await prisma.systemSettings.findUnique({
                where: { id: "settings" },
                select: { allowStaffCompleteFallback: true },
            });
            const fallbackAllowed = settings?.allowStaffCompleteFallback ?? true;
            if (!fallbackAllowed) {
                return { ok: false, status: 403, error: "Doctor completes visits. Reception fallback completion is disabled." };
            }
            const trimmed = typeof req.reason === "string" ? req.reason.trim() : "";
            if (trimmed.length < 3 || trimmed.length > 300) {
                return { ok: false, status: 400, error: "A reason (3-300 characters) is required when reception marks a visit completed." };
            }
            completedByStaff = true;
            completionReason = trimmed;
        }
    }

    const appointment = await prisma.appointment.update({
        where: { id: req.appointmentId },
        data: {
            status: req.status as any,
            amountPaid: req.status === "COMPLETED" ? (req.amountPaid ?? 0) : 0,
            price: req.price !== undefined ? req.price : undefined,
            discount: req.discount !== undefined ? req.discount : undefined,
        },
        include: { treatment: { select: { name: true, price: true } }, patient: { select: { name: true } } },
    });

    if (req.status === "Not_Visited" && existing.status !== "Not_Visited") {
        await prisma.user.update({ where: { id: existing.patientId }, data: { noShowCount: { increment: 1 } } });
    } else if (existing.status === "Not_Visited" && req.status !== "Not_Visited") {
        await prisma.user.update({ where: { id: existing.patientId }, data: { noShowCount: { decrement: 1 } } });
    }

    if (appointment.googleEventId) {
        (async () => {
            try {
                if (req.status === "CANCELLED" || req.status === "Not_Visited") {
                    await deleteCalendarEvent(appointment.googleEventId!);
                } else if (req.status === "COMPLETED") {
                    await updateCalendarEvent({
                        eventId: appointment.googleEventId!,
                        summary: `✅ ${appointment.treatment.name} — ${appointment.patient?.name || "Patient"} (Completed)`,
                        description: `Treatment: ${appointment.treatment.name}\nStatus: COMPLETED\nAmount Paid Today: Rs. ${(appointment.amountPaid ?? 0).toLocaleString("en-PK")}`,
                        startTime: appointment.startTime,
                        endTime: appointment.endTime,
                        patientName: appointment.patient?.name || "Patient",
                    });
                }
            } catch (syncError) {
                console.error("Google Calendar sync error:", syncError);
            }
        })();
    }

    await logAudit({
        userId: req.actor.id,
        action: req.status === "CANCELLED" ? "CANCEL_APPOINTMENT" : `APPOINTMENT_${req.status}`,
        entity: "Appointment",
        entityId: req.appointmentId,
        details: {
            previousStatus: existing.status,
            newStatus: req.status,
            actorRole: req.actor.activeRole as AppRole,
            actorName: req.actor.name,
            ...(completedByStaff ? { completedByStaff: true, reason: completionReason } : {}),
            amountPaid: appointment.amountPaid,
            discount: appointment.discount,
        },
        ipAddress: req.ipAddress,
    });

    return {
        ok: true,
        appointment,
        message: req.status === "COMPLETED"
            ? `Patient checked out — Rs. ${(appointment.amountPaid ?? 0).toLocaleString("en-PK")} recorded`
            : `Appointment marked as ${req.status}`,
    };
}
