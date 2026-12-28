import prisma from "./prisma";
import { deleteCalendarEvent } from "./googleCalendar";
import { getKarachiDayBoundaries, getKarachiTodayStr } from "./timezone";
const revalidatePath = (..._args: any[]) => { };

/**
 * Automatically marks passed appointments from previous days (before 12:00 AM Asia/Karachi today) as Not_Visited (Missed).
 * Same-day appointments are NEVER marked Missed during the day; they are only expired at 12:00 AM midnight.
 * - Increments patient's noShowCount.
 * - Cleans up Google Calendar events in the background.
 */
export async function expirePastAppointments(): Promise<{
    updatedCount: number;
    updatedIds: string[];
}> {
    try {
        const todayStr = getKarachiTodayStr();
        const { startOfDay: cutoffTime } = getKarachiDayBoundaries(todayStr);

        // Find candidate appointments
        const overdueAppointments = await prisma.appointment.findMany({
            where: {
                status: {
                    in: ["SCHEDULED", "CONFIRMED", "RESCHEDULED"],
                },
                startTime: {
                    lt: cutoffTime,
                },
            },
            select: {
                id: true,
                patientId: true,
                googleEventId: true,
            },
        });

        if (overdueAppointments.length === 0) {
            return { updatedCount: 0, updatedIds: [] };
        }

        const appointmentIds = overdueAppointments.map((a) => a.id);
        const patientIdCountMap = new Map<string, number>();

        overdueAppointments.forEach((a) => {
            if (a.patientId) {
                patientIdCountMap.set(
                    a.patientId,
                    (patientIdCountMap.get(a.patientId) || 0) + 1
                );
            }
        });

        // 1. Batch update appointment statuses to Not_Visited
        await prisma.appointment.updateMany({
            where: {
                id: { in: appointmentIds },
            },
            data: {
                status: "Not_Visited",
            },
        });

        // 2. Increment noShowCount for affected patients
        for (const [patientId, count] of patientIdCountMap.entries()) {
            try {
                await prisma.user.update({
                    where: { id: patientId },
                    data: {
                        noShowCount: { increment: count },
                    } as any,
                });
            } catch (userErr) {
                console.error(`Failed to increment noShowCount for user ${patientId}:`, userErr);
            }
        }

        // 3. Remove events from Google Calendar in the background
        const googleEventIds = overdueAppointments
            .map((a) => a.googleEventId)
            .filter((id): id is string => Boolean(id));

        if (googleEventIds.length > 0) {
            (async () => {
                for (const gId of googleEventIds) {
                    try {
                        await deleteCalendarEvent(gId);
                    } catch (calErr) {
                        // Suppress background sync errors
                    }
                }
            })();
        }

        try {
            revalidatePath("/admin", "layout");
            revalidatePath("/staff", "layout");
        } catch {
            // Ignore if called outside request context
        }

        return {
            updatedCount: appointmentIds.length,
            updatedIds: appointmentIds,
        };
    } catch (err) {
        console.error("Error expiring past appointments:", err);
        return { updatedCount: 0, updatedIds: [] };
    }
}
