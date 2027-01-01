import { withoutMoney } from "@/lib/withoutMoney";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getKarachiDayBoundaries, getKarachiTodayStr } from "@/lib/timezone";
import { requireDoctorContext } from "@/lib/auth/doctorScope";
import { logFrontendAudit } from "@/lib/audit";
import { applyAppointmentCaseOutcome } from "@/lib/services/treatmentEpisodes";

const statusSchema = z.object({
    status: z.enum(["IN_PROGRESS", "COMPLETED"]),
    caseOutcome: z.enum(["ONGOING", "COMPLETED"]).optional(),
});

// Required role: DOCTOR (only own appointments; 403 otherwise)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const ctx = await requireDoctorContext();
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    try {
        const { id } = await params;
        const parsed = statusSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: "Doctors may only mark appointments as IN_PROGRESS or COMPLETED." },
                { status: 400 }
            );
        }

        const existing = await prisma.appointment.findUnique({
            where: { id },
            select: {
                id: true,
                doctorId: true,
                status: true,
                startTime: true,
                patientTreatmentId: true,
                treatment: { select: { isMultiSession: true } },
                patientTreatment: { select: { clinicalStatus: true } },
            },
        });
        if (!existing) {
            return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
        }
        if (existing.doctorId !== ctx.doctorId) {
            return NextResponse.json(
                { error: "Forbidden: You can only update your own appointments." },
                { status: 403 }
            );
        }

        const allowedFrom: Record<string, string[]> = {
            SCHEDULED: ["IN_PROGRESS", "COMPLETED"],
            RESCHEDULED: ["IN_PROGRESS", "COMPLETED"],
            ARRIVED: ["IN_PROGRESS", "COMPLETED"],
            IN_PROGRESS: ["COMPLETED"],
            COMPLETED: ["COMPLETED"],
        };
        if (!allowedFrom[existing.status]?.includes(parsed.data.status)) {
            return NextResponse.json(
                { error: `Cannot transition appointment from ${existing.status} to ${parsed.data.status}.` },
                { status: 400 }
            );
        }

        if (existing.startTime > getKarachiDayBoundaries(getKarachiTodayStr()).endOfDay) {
            return NextResponse.json(
                { error: "This visit is booked for a later day and cannot be started or completed yet." },
                { status: 400 }
            );
        }

        const updated = await prisma.appointment.update({
            where: { id },
            data: { status: parsed.data.status },
            select: { id: true, status: true },
        });

        let episodeResult: { patientTreatmentId: string | null; clinicalStatus: "IN_PROGRESS" | "COMPLETED" } | null =
            null;

        if (parsed.data.caseOutcome) {
            episodeResult = await applyAppointmentCaseOutcome(id, parsed.data.caseOutcome, ctx.user.id);
        } else if (
            parsed.data.status === "COMPLETED" &&
            !existing.patientTreatmentId &&
            existing.treatment.isMultiSession
        ) {
            // Inherently multi-session procedure completed without explicit final-close -> keep episode ONGOING
            episodeResult = await applyAppointmentCaseOutcome(id, "ONGOING", ctx.user.id);
        }

        await logFrontendAudit({
            userId: ctx.user.id,
            role: ctx.user.role,
            action: `DOCTOR_APPT_${parsed.data.status}`,
            entity: "Appointment",
            entityId: id,
            oldValue: { status: existing.status },
            newValue: {
                status: updated.status,
                ...(episodeResult ? { caseOutcome: episodeResult.clinicalStatus, patientTreatmentId: episodeResult.patientTreatmentId } : {}),
            },
        });

        return NextResponse.json({
            appointment: withoutMoney(updated),
            episode: withoutMoney(episodeResult),
        });
    } catch {
        return NextResponse.json({ error: "Failed to update appointment status." }, { status: 500 });
    }
}
