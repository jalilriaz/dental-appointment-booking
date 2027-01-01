import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";

function getIp(req: Request): string | null {
    return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

// Required role: ADMIN
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const reactivate = Boolean(body?.reactivate);

        const doctor = await prisma.doctor.findUnique({
            where: { id },
            include: { user: { select: { id: true, role: true, isActive: true } } },
        });
        if (!doctor) {
            return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
        }

        if (!reactivate) {
            if (doctor.isLead) {
                return NextResponse.json(
                    { error: "The Lead Doctor profile cannot be deactivated." },
                    { status: 403 }
                );
            }

            const upcomingCount = await prisma.appointment.count({
                where: {
                    doctorId: id,
                    startTime: { gt: new Date() },
                    status: { in: ["SCHEDULED", "RESCHEDULED", "ARRIVED"] },
                },
            });

            if (upcomingCount > 0) {
                return NextResponse.json(
                    {
                        error: `Cannot deactivate ${doctor.name}: ${upcomingCount} upcoming appointment(s) must be reassigned or cancelled first.`,
                        upcomingCount,
                    },
                    { status: 409 }
                );
            }

            if (doctor.user?.role === "ADMIN" && doctor.user.isActive) {
                const activeAdmins = await prisma.user.count({
                    where: { role: "ADMIN", isActive: true, deletedAt: null },
                });
                if (activeAdmins <= 1) {
                    return NextResponse.json(
                        { error: "Cannot deactivate the last active clinic administrator." },
                        { status: 409 }
                    );
                }
            }

            await prisma.$transaction(async (tx) => {
                await tx.doctor.update({
                    where: { id },
                    data: { isActive: false },
                });
                if (doctor.userId) {
                    await tx.user.update({
                        where: { id: doctor.userId },
                        data: {
                            isActive: false,
                            deletedAt: new Date(),
                            tokenVersion: { increment: 1 },
                        },
                    });
                }
            });

            await logFrontendAudit({
                userId: auth.user.id,
                role: auth.user.role,
                action: "DEACTIVATE_DOCTOR",
                entity: "Doctor",
                entityId: id,
                oldValue: { isActive: doctor.isActive },
                newValue: { isActive: false },
                ip: getIp(req),
            });

            return NextResponse.json({ success: true, isActive: false });
        }

        // Reactivate
        await prisma.$transaction(async (tx) => {
            await tx.doctor.update({ where: { id }, data: { isActive: true } });
            if (doctor.userId) {
                await tx.user.update({
                    where: { id: doctor.userId },
                    data: { isActive: true, deletedAt: null },
                });
            }
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "REACTIVATE_DOCTOR",
            entity: "Doctor",
            entityId: id,
            oldValue: { isActive: doctor.isActive },
            newValue: { isActive: true },
            ip: getIp(req),
        });

        return NextResponse.json({ success: true, isActive: true });
    } catch (err) {
        const msg = safeMessage(err, "Failed to update doctor status.");
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
