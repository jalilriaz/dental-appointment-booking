"use server";

import { ApptStatus } from "@/src/generated/client";
import { requireActionRole } from "@/lib/auth/permissions";
import { transitionAppointmentStatus } from "@/lib/services/appointmentStatus";
import { apptStatusEnum } from "@/lib/validations/settings";

export async function changeAppointmentStatusAction(
    appointmentId: string,
    rawNextStatus: string,
    reason?: string
): Promise<{ success: boolean; status?: ApptStatus; statusCode?: number; waitlistMatches?: number; error?: string }> {
    const auth = await requireActionRole(["ADMIN", "DOCTOR", "STAFF"]);
    if (!auth.ok) {
        return { success: false, statusCode: auth.status, error: auth.error };
    }

    const parsed = apptStatusEnum.safeParse(rawNextStatus);
    if (!parsed.success || !appointmentId) {
        return { success: false, statusCode: 400, error: "Invalid appointment ID or status." };
    }

    return transitionAppointmentStatus({
        appointmentId,
        nextStatus: parsed.data as ApptStatus,
        actorUserId: auth.user.id,
        actor: auth.user,
        reason,
    });
}
