import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireDoctorContext } from "@/lib/auth/doctorScope";
import { logFrontendAudit } from "@/lib/audit";
import { applyAppointmentCaseOutcome } from "@/lib/services/treatmentEpisodes";

const noteSchema = z.object({
    noteId: z.string().uuid().optional().nullable(),
    diagnosis: z.string().trim().max(2000).optional().nullable(),
    treatmentDone: z.string().trim().min(2, "Treatment done is required.").max(2000),
    prescription: z.string().trim().max(2000).optional().nullable(),
    remarks: z.string().trim().max(2000).optional().nullable(),
    odontogramData: z.unknown().optional().nullable(),
    caseOutcome: z.enum(["ONGOING", "COMPLETED"]).optional(),
});

// Required role: DOCTOR (only own appointments; 403 otherwise)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const ctx = await requireDoctorContext();
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    try {
        const { id } = await params;
        const parsed = noteSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid clinical note payload." },
                { status: 400 }
            );
        }

        const appt = await prisma.appointment.findUnique({
            where: { id },
            select: { id: true, doctorId: true, patientId: true },
        });
        if (!appt) {
            return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
        }
        if (appt.doctorId !== ctx.doctorId) {
            return NextResponse.json(
                { error: "Forbidden: You can only add or edit notes on your own appointments." },
                { status: 403 }
            );
        }

        const payloadData = {
            diagnosis: parsed.data.diagnosis || null,
            treatmentDone: parsed.data.treatmentDone,
            prescription: parsed.data.prescription || null,
            remarks: parsed.data.remarks || null,
            ...(parsed.data.odontogramData !== undefined
                ? { odontogramData: parsed.data.odontogramData ? (parsed.data.odontogramData as object) : undefined }
                : {}),
        };

        let note;
        let action: "CREATE_CLINICAL_NOTE" | "UPDATE_CLINICAL_NOTE" = "CREATE_CLINICAL_NOTE";

        if (parsed.data.noteId) {
            const existing = await prisma.clinicalNote.findFirst({
                where: { id: parsed.data.noteId, appointmentId: id },
                select: { id: true },
            });
            if (!existing) {
                return NextResponse.json({ error: "Clinical note not found for this appointment." }, { status: 404 });
            }
            action = "UPDATE_CLINICAL_NOTE";
            note = await prisma.clinicalNote.update({
                where: { id: existing.id },
                data: payloadData,
            });
        } else {
            note = await prisma.clinicalNote.create({
                data: {
                    appointmentId: id,
                    ...payloadData,
                },
            });
        }

        let episode = null;
        if (parsed.data.caseOutcome) {
            episode = await applyAppointmentCaseOutcome(id, parsed.data.caseOutcome, ctx.user.id);
        }

        await logFrontendAudit({
            userId: ctx.user.id,
            role: ctx.user.role,
            action,
            entity: "ClinicalNote",
            entityId: note.id,
            newValue: {
                appointmentId: id,
                treatmentDone: note.treatmentDone,
                ...(episode ? { caseOutcome: episode.clinicalStatus, patientTreatmentId: episode.patientTreatmentId } : {}),
            },
        });

        return NextResponse.json(
            { success: true, note, episode },
            { status: action === "CREATE_CLINICAL_NOTE" ? 201 : 200 }
        );
    } catch {
        return NextResponse.json({ error: "Failed to save clinical note." }, { status: 500 });
    }
}

// Required role: DOCTOR (only own appointments; 403 otherwise)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const ctx = await requireDoctorContext();
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    try {
        const { id } = await params;
        const { searchParams } = new URL(req.url);
        const noteId = searchParams.get("noteId");

        if (!noteId) {
            return NextResponse.json({ error: "noteId query parameter is required." }, { status: 400 });
        }

        const appt = await prisma.appointment.findUnique({
            where: { id },
            select: { id: true, doctorId: true },
        });
        if (!appt) {
            return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
        }
        if (appt.doctorId !== ctx.doctorId) {
            return NextResponse.json(
                { error: "Forbidden: You can only delete notes on your own appointments." },
                { status: 403 }
            );
        }

        const existing = await prisma.clinicalNote.findFirst({
            where: { id: noteId, appointmentId: id },
        });
        if (!existing) {
            return NextResponse.json({ error: "Clinical note not found for this appointment." }, { status: 404 });
        }

        await prisma.clinicalNote.delete({ where: { id: existing.id } });

        await logFrontendAudit({
            userId: ctx.user.id,
            role: ctx.user.role,
            action: "DELETE_CLINICAL_NOTE",
            entity: "ClinicalNote",
            entityId: existing.id,
            oldValue: {
                appointmentId: id,
                diagnosis: existing.diagnosis,
                treatmentDone: existing.treatmentDone,
                prescription: existing.prescription,
                remarks: existing.remarks,
            },
        });

        return NextResponse.json({ success: true });
    } catch {
        return NextResponse.json({ error: "Failed to delete clinical note." }, { status: 500 });
    }
}
