import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import AuditLogsPanel from "@/features/operations/AuditLogsPanel";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/audit-logs" });

    const [logs, total, users, actionsRaw] = await Promise.all([
        prisma.auditLog.findMany({
            include: {
                user: { select: { id: true, name: true, email: true, role: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 25,
        }),
        prisma.auditLog.count(),
        prisma.user.findMany({
            where: { role: { in: ["ADMIN", "STAFF", "DOCTOR"] } },
            select: { id: true, name: true, email: true, role: true },
            orderBy: { name: "asc" },
        }),
        prisma.auditLog.findMany({
            distinct: ["action"],
            select: { action: true },
            orderBy: { action: "asc" },
        }),
    ]);

    const serialized = logs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
    }));

    return (
        <AuditLogsPanel
            initialLogs={serialized}
            initialTotal={total}
            users={users}
            actions={actionsRaw.map((a) => a.action)}
        />
    );
}
