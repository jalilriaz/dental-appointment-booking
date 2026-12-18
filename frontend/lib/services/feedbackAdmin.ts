import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";

export type FeedbackModerationStatus = "PENDING" | "APPROVED" | "REJECTED";

export async function getFeedbackDashboardData() {
    const reviews = await prisma.feedback.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
    });

    return {
        reviews: reviews.map((r) => ({
            id: r.id,
            patientName: r.patientName,
            patientEmail: r.patientEmail,
            treatmentName: r.treatmentName || "Dental Consultation",
            rating: r.rating,
            comment: r.comment,
            source: r.source,
            status: r.status as FeedbackModerationStatus,
            isPublished: r.isPublished,
            clinicResponse: r.clinicResponse,
            createdAt: r.createdAt.toISOString(),
        })),
    };
}

export async function updateFeedbackEntry(
    id: string,
    input: { status?: FeedbackModerationStatus; isPublished?: boolean; clinicResponse?: string | null },
    actorUserId: string
) {
    const existing = await prisma.feedback.findUnique({
        where: { id },
        select: { id: true, status: true, isPublished: true, clinicResponse: true, patientName: true },
    });
    if (!existing) {
        throw new Error("Feedback entry not found.");
    }

    const nextStatus: FeedbackModerationStatus | undefined =
        input.status !== undefined
            ? input.status
            : input.isPublished !== undefined
              ? input.isPublished
                  ? "APPROVED"
                  : "REJECTED"
              : undefined;

    const nextPublished =
        nextStatus !== undefined
            ? nextStatus === "APPROVED"
            : input.isPublished !== undefined
              ? input.isPublished
              : undefined;

    const updated = await prisma.feedback.update({
        where: { id },
        data: {
            ...(nextStatus !== undefined ? { status: nextStatus } : {}),
            ...(nextPublished !== undefined ? { isPublished: nextPublished } : {}),
            ...(input.clinicResponse !== undefined
                ? {
                      clinicResponse: input.clinicResponse?.trim() || null,
                      respondedAt: input.clinicResponse?.trim() ? new Date() : null,
                  }
                : {}),
        },
    });

    const auditAction =
        nextStatus === "APPROVED"
            ? "APPROVE_FEEDBACK"
            : nextStatus === "REJECTED"
              ? "REJECT_FEEDBACK"
              : "UPDATE_FEEDBACK";

    await logFrontendAudit({
        userId: actorUserId,
        role: "ADMIN",
        action: auditAction,
        entity: "Feedback",
        entityId: id,
        oldValue: { status: existing.status, isPublished: existing.isPublished },
        newValue: {
            status: updated.status,
            isPublished: updated.isPublished,
            responded: Boolean(updated.clinicResponse),
        },
    });

    return updated;
}

export async function deleteFeedbackEntry(id: string, actorUserId: string) {
    const existing = await prisma.feedback.findUnique({
        where: { id },
        select: { id: true, patientName: true, rating: true, status: true },
    });
    if (!existing) {
        throw new Error("Feedback entry not found.");
    }

    await prisma.feedback.delete({ where: { id } });

    await logFrontendAudit({
        userId: actorUserId,
        role: "ADMIN",
        action: "DELETE_FEEDBACK",
        entity: "Feedback",
        entityId: id,
        oldValue: {
            patientName: existing.patientName,
            rating: existing.rating,
            status: existing.status,
        },
    });
}
