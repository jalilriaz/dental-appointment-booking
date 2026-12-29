import prisma from "@/lib/prisma";
import type { Prisma } from "@/src/generated/client";
import type { NotificationLogRow } from "@/features/operations/types";

export interface NotificationLogQuery {
    page?: number;
    limit?: number;
    status?: string;
    channel?: string;
    q?: string;
}

export async function getPaginatedNotificationLogs(query: NotificationLogQuery = {}) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 15));
    const status = (query.status || "ALL").trim().toUpperCase();
    const channel = (query.channel || "ALL").trim().toUpperCase();
    const q = (query.q || "").trim();

    const baseWhere: Prisma.NotificationLogWhereInput = {
        ...(channel && channel !== "ALL"
            ? { channel: channel as "WHATSAPP" | "EMAIL" | "SMS" }
            : {}),
        ...(q
            ? {
                  OR: [
                      { recipient: { contains: q, mode: "insensitive" } },
                      { templateKey: { contains: q, mode: "insensitive" } },
                      { messagePreview: { contains: q, mode: "insensitive" } },
                      { patient: { name: { contains: q, mode: "insensitive" } } },
                  ],
              }
            : {}),
    };

    const where: Prisma.NotificationLogWhereInput = {
        ...baseWhere,
        ...(status && status !== "ALL"
            ? { status: status as "SENT" | "FAILED" | "SKIPPED" | "PENDING" }
            : {}),
    };

    const [logsRaw, total, statusGroups] = await Promise.all([
        prisma.notificationLog.findMany({
            where,
            include: { patient: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.notificationLog.count({ where }),
        prisma.notificationLog.groupBy({
            by: ["status"],
            where: baseWhere,
            _count: { _all: true },
        }),
    ]);

    const counts = { all: 0, sent: 0, failed: 0, skipped: 0 };
    for (const grp of statusGroups) {
        const c = grp._count._all;
        counts.all += c;
        if (grp.status === "SENT") counts.sent += c;
        else if (grp.status === "FAILED") counts.failed += c;
        else if (grp.status === "SKIPPED") counts.skipped += c;
    }

    const logs: NotificationLogRow[] = logsRaw.map((l) => ({
        id: l.id,
        channel: l.channel,
        recipient: l.recipient,
        templateKey: l.templateKey,
        messagePreview: l.messagePreview,
        status: l.status,
        errorMessage: l.errorMessage,
        sentAt: l.sentAt ? l.sentAt.toISOString() : null,
        createdAt: l.createdAt.toISOString(),
        patientName: l.patient?.name || null,
    }));

    return {
        logs,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        counts,
    };
}
