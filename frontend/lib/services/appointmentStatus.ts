import prisma from "@/lib/prisma";
import { ApptStatus } from "@/src/generated/client";
import { canTransitionStatus } from "@/lib/constants/status";
import { logFrontendAudit } from "@/lib/audit";
import { can, type VerifiedSessionUser } from "@/lib/auth/role-permissions";
import { isFeatureEnabled } from "@/lib/features";
import { findWaitlistBackfillMatches } from "@/lib/services/waitlist";
import { revalidatePath } from "next/cache";

export interface StatusTransitionInput {
    appointmentId: string;
    nextStatus: ApptStatus;
    actorUserId: string;
    actor?: Pick<VerifiedSessionUser, "id" | "role" | "roles" | "activeRole" | "name">;
    reason?: string;
}

export async function transitionAppointmentStatus({
    appointmentId,
    nextStatus,
    actorUserId,
    actor,
    reason,
}: StatusTransitionInput): Promise<{ success: boolean; status?: ApptStatus; statusCode?: number; waitlistMatches?: number; error?: string }> {
    const existing = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        select: { id: true, status: true, patientId: true, startTime: true, treatmentId: true },
    });

    if (!existing) {
        return { success: false, statusCode: 404, error: "Appointment not found" };
    }

    if (!canTransitionStatus(existing.status, nextStatus)) {
        return {
            success: false,
            statusCode: 400,
            error: `Cannot change status from ${existing.status} to ${nextStatus}`,
        };
    }

    const isDoctor = actor ? can(actor, "appointments:notes:write") : false;
    const isAdmin = actor ? can(actor, "revenue:read") : false;
    const isStaffOnly = Boolean(actor && !isDoctor && !isAdmin);

    if (nextStatus === "IN_PROGRESS" && actor && !isDoctor) {
        return {
            success: false,
            statusCode: 403,
            error: "Only the doctor can mark a visit as With doctor.",
        };
    }

    let completedByStaff = false;
    let completionReason: string | undefined;

    if (nextStatus === "COMPLETED") {
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        if (existing.startTime > todayEnd) {
            return {
                success: false,
                statusCode: 400,
                error: "Cannot complete a future appointment before its scheduled date.",
            };
        }

        if (isStaffOnly) {
            const settings = await prisma.systemSettings.findUnique({
                where: { id: "settings" },
                select: { allowStaffCompleteFallback: true },
            });
            if (settings && settings.allowStaffCompleteFallback === false) {
                return {
                    success: false,
                    statusCode: 403,
                    error: "Reception completion fallback is disabled. Doctor completes visits.",
                };
            }
            const trimmed = typeof reason === "string" ? reason.trim() : "";
            if (trimmed.length < 3 || trimmed.length > 300) {
                return {
                    success: false,
                    statusCode: 400,
                    error: "A reason (3–300 characters) is required when reception marks a visit completed.",
                };
            }
            completedByStaff = true;
            completionReason = trimmed;
        }
    }

    await prisma.$transaction(async (tx) => {
        await tx.appointment.update({
            where: { id: appointmentId },
            data: { status: nextStatus },
        });

        if (nextStatus === "Not_Visited" && existing.status !== "Not_Visited") {
            await tx.user.update({
                where: { id: existing.patientId },
                data: { noShowCount: { increment: 1 } },
            });
        } else if (existing.status === "Not_Visited" && nextStatus !== "Not_Visited") {
            await tx.user.update({
                where: { id: existing.patientId },
                data: { noShowCount: { decrement: 1 } },
            });
        }
    });

    await logFrontendAudit({
        userId: actorUserId,
        action: nextStatus === "CANCELLED" ? "CANCEL_APPOINTMENT" : `APPOINTMENT_${nextStatus}`,
        entity: "Appointment",
        entityId: appointmentId,
        details: {
            previousStatus: existing.status,
            nextStatus,
            ...(completedByStaff
                ? { completedByStaff: true, actorName: actor?.name, reason: completionReason }
                : {}),
        },
    });

    revalidatePath("/admin");
    revalidatePath("/doctor");
    revalidatePath("/staff");
    revalidatePath("/admin/appointments");
    revalidatePath("/staff/appointments");

    const waitlistOn = nextStatus === "CANCELLED" ? await isFeatureEnabled("waitlist") : false;
    const matches = waitlistOn
        ? await findWaitlistBackfillMatches(existing.startTime, existing.treatmentId).catch(() => [])
        : [];

    return { success: true, status: nextStatus, waitlistMatches: matches.length };
}
