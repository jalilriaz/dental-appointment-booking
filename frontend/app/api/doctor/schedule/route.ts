import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireDoctorContext } from "@/lib/auth/doctorScope";
import { logFrontendAudit } from "@/lib/audit";

const leaveSchema = z.object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date (YYYY-MM-DD) is required."),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid end date (YYYY-MM-DD) is required."),
    reason: z.string().trim().min(3, "Please provide a reason for leave.").max(500),
});

// Required role: DOCTOR
export async function GET() {
    const ctx = await requireDoctorContext();
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    const [doctor, leaveRequests] = await Promise.all([
        prisma.doctor.findUnique({
            where: { id: ctx.doctorId },
            select: {
                id: true,
                name: true,
                workingDays: true,
                workStart: true,
                workEnd: true,
                breakStart: true,
                breakEnd: true,
                unavailableFrom: true,
                unavailableTo: true,
                unavailableReason: true,
            },
        }),
        prisma.doctorLeaveRequest.findMany({
            where: { doctorId: ctx.doctorId },
            orderBy: { createdAt: "desc" },
            take: 30,
        }),
    ]);

    return NextResponse.json({ doctor, leaveRequests });
}

// Required role: DOCTOR
export async function POST(req: Request) {
    const ctx = await requireDoctorContext();
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    try {
        const parsed = leaveSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid leave request." },
                { status: 400 }
            );
        }

        const start = new Date(`${parsed.data.startDate}T00:00:00+05:00`);
        const end = new Date(`${parsed.data.endDate}T23:59:59+05:00`);
        if (end < start) {
            return NextResponse.json({ error: "End date cannot be earlier than start date." }, { status: 400 });
        }

        const created = await prisma.doctorLeaveRequest.create({
            data: {
                doctorId: ctx.doctorId,
                startDate: start,
                endDate: end,
                reason: parsed.data.reason,
                status: "PENDING",
            },
        });

        await logFrontendAudit({
            userId: ctx.user.id,
            role: ctx.user.role,
            action: "SUBMIT_LEAVE_REQUEST",
            entity: "DoctorLeaveRequest",
            entityId: created.id,
            newValue: {
                startDate: parsed.data.startDate,
                endDate: parsed.data.endDate,
                reason: created.reason,
            },
        });

        return NextResponse.json({ leaveRequest: created }, { status: 201 });
    } catch {
        return NextResponse.json({ error: "Failed to submit leave request." }, { status: 500 });
    }
}
