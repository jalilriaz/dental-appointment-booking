import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";

// Read-only AuditLog endpoint. Required role: ADMIN (no POST/PATCH/DELETE allowed).
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const url = new URL(req.url);
    const userId = url.searchParams.get("userId")?.trim() || undefined;
    const action = url.searchParams.get("action")?.trim() || undefined;
    const dateFrom = url.searchParams.get("dateFrom")?.trim() || undefined;
    const dateTo = url.searchParams.get("dateTo")?.trim() || undefined;
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(10, parseInt(url.searchParams.get("limit") || "25", 10) || 25));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (userId) where.userId = userId;
    if (action) where.action = action;
    if (dateFrom || dateTo) {
        const createdAt: Record<string, Date> = {};
        if (dateFrom) createdAt.gte = new Date(`${dateFrom}T00:00:00+05:00`);
        if (dateTo) createdAt.lte = new Date(`${dateTo}T23:59:59.999+05:00`);
        where.createdAt = createdAt;
    }

    const [logs, total, users, actionsRaw] = await Promise.all([
        prisma.auditLog.findMany({
            where,
            include: {
                user: { select: { id: true, name: true, email: true, role: true } },
            },
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
        }),
        prisma.auditLog.count({ where }),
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

    return NextResponse.json({
        logs,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        users,
        actions: actionsRaw.map((a) => a.action),
    });
}
