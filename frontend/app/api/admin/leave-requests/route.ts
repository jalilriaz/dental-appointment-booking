import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";

const reviewSchema = z.object({
    id: z.string().min(1),
    status: z.enum(["APPROVED", "REJECTED"]),
});

// Required role: ADMIN
export async function GET() {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const requests = await prisma.doctorLeaveRequest.findMany({
        include: { doctor: { select: { id: true, name: true, specialty: true } } },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 100,
    });
    return NextResponse.json({ requests });
}

// Required role: ADMIN
export async function PATCH(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const parsed = reviewSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid leave review payload." }, { status: 400 });
        }

        const existing = await prisma.doctorLeaveRequest.findUnique({
            where: { id: parsed.data.id },
        });
        if (!existing) {
            return NextResponse.json({ error: "Leave request not found." }, { status: 404 });
        }

        // Booking reads approved requests directly, so one leave never overwrites another
        const updated = await prisma.doctorLeaveRequest.update({
            where: { id: parsed.data.id },
            data: {
                status: parsed.data.status,
                reviewedById: auth.user.id,
                reviewedAt: new Date(),
            },
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: `LEAVE_REQUEST_${parsed.data.status}`,
            entity: "DoctorLeaveRequest",
            entityId: updated.id,
            oldValue: { status: existing.status },
            newValue: { status: updated.status },
        });

        return NextResponse.json({ leaveRequest: updated });
    } catch {
        return NextResponse.json({ error: "Failed to review leave request." }, { status: 500 });
    }
}
