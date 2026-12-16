import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireDoctorContext } from "@/lib/auth/doctorScope";
import { logFrontendAudit } from "@/lib/audit";

const noteSchema = z.object({
    diagnosis: z.string().trim().max(2000).optional().nullable(),
    treatmentDone: z.string().trim().min(2, "Treatment done is required.").max(2000),
    prescription: z.string().trim().max(2000).optional().nullable(),
    remarks: z.string().trim().max(2000).optional().nullable(),
    odontogramData: z.unknown().optional().nullable(),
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
                { error: "Forbidden: You can only add notes to your own appointments." },
                { status: 403 }
            );
        }

        const note = await prisma.clinicalNote.create({
            data: {
                appointmentId: id,
                diagnosis: parsed.data.diagnosis || null,
                treatmentDone: parsed.data.treatmentDone,
                prescription: parsed.data.prescription || null,
                remarks: parsed.data.remarks || null,
                odontogramData: parsed.data.odontogramData ? (parsed.data.odontogramData as object) : undefined,
            },
        });

        await logFrontendAudit({
            userId: ctx.user.id,
            role: ctx.user.role,
            action: "CREATE_CLINICAL_NOTE",
            entity: "ClinicalNote",
            entityId: note.id,
            newValue: { appointmentId: id, treatmentDone: note.treatmentDone },
        });

        return NextResponse.json({ note }, { status: 201 });
    } catch {
        return NextResponse.json({ error: "Failed to save clinical note." }, { status: 500 });
    }
}
