import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";

const reassignSchema = z.object({
    doctorId: z.string().min(1, "Target doctor is required."),
    reassignUpcomingAppointments: z.boolean().optional().default(false),
});

function getIp(req: Request): string | null {
    return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

// Required role: ADMIN
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const parsed = reassignSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid payload." },
                { status: 400 }
            );
        }

        const [patient, targetDoctor] = await Promise.all([
            prisma.user.findUnique({
                where: { id },
                select: { id: true, role: true, primaryDoctorId: true, name: true },
            }),
            prisma.doctor.findUnique({
                where: { id: parsed.data.doctorId },
                select: { id: true, name: true, isActive: true },
            }),
        ]);

        if (!patient || patient.role !== "PATIENT") {
            return NextResponse.json({ error: "Patient not found." }, { status: 404 });
        }
        if (!targetDoctor || !targetDoctor.isActive) {
            return NextResponse.json({ error: "Target doctor is not active." }, { status: 400 });
        }

        const previousDoctorId = patient.primaryDoctorId;
        let reassignedAppointments = 0;

        await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id },
                data: { primaryDoctorId: targetDoctor.id },
            });

            if (parsed.data.reassignUpcomingAppointments) {
                const res = await tx.appointment.updateMany({
                    where: {
                        patientId: id,
                        startTime: { gt: new Date() },
                        status: { in: ["SCHEDULED", "RESCHEDULED", "ARRIVED"] },
                    },
                    data: { doctorId: targetDoctor.id },
                });
                reassignedAppointments = res.count;
            }
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "REASSIGN_PATIENT_DOCTOR",
            entity: "User",
            entityId: id,
            oldValue: { primaryDoctorId: previousDoctorId },
            newValue: { primaryDoctorId: targetDoctor.id, reassignedAppointments },
            ip: getIp(req),
        });

        return NextResponse.json({
            success: true,
            primaryDoctorId: targetDoctor.id,
            doctorName: targetDoctor.name,
            reassignedAppointments,
        });
    } catch {
        return NextResponse.json({ error: "Failed to reassign patient." }, { status: 500 });
    }
}
