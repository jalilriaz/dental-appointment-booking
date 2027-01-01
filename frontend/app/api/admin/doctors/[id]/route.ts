import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";

const updateDoctorSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().email().max(150).optional(),
    phone: z.string().trim().max(40).optional().nullable(),
    role: z.string().trim().min(2).max(120).optional(),
    pmdcReg: z.string().trim().max(60).optional().nullable(),
    qualifications: z.string().trim().max(200).optional(),
    experience: z.string().trim().max(100).optional(),
    specialty: z.string().trim().max(250).optional(),
    operatory: z.string().trim().max(100).optional(),
    consultationFee: z.coerce.number().int().min(0).optional(),
    image: z.string().trim().max(500).optional().nullable(),
    workingDays: z.string().trim().min(3).optional(),
    workStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    workEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    breakStart: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable().or(z.literal("")),
    breakEnd: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable().or(z.literal("")),
    assignedServiceIds: z.array(z.string()).optional(),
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
        const body = await req.json();
        const parsed = updateDoctorSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid doctor update payload." },
                { status: 400 }
            );
        }

        const existing = await prisma.doctor.findUnique({
            where: { id },
            include: {
                user: { select: { id: true, email: true, phone: true } },
                assignedServices: { select: { treatmentId: true } },
            },
        });
        if (!existing) {
            return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
        }

        const data = parsed.data;
        const normalizedEmail = data.email?.toLowerCase();
        if (normalizedEmail && normalizedEmail !== existing.user?.email) {
            const emailTaken = await prisma.user.findUnique({ where: { email: normalizedEmail } });
            if (emailTaken && emailTaken.id !== existing.userId) {
                return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
            }
        }

        const updated = await prisma.$transaction(async (tx) => {
            if (existing.userId && (data.name !== undefined || normalizedEmail !== undefined || data.phone !== undefined)) {
                await tx.user.update({
                    where: { id: existing.userId },
                    data: {
                        ...(data.name !== undefined ? { name: data.name } : {}),
                        ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
                        ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
                    },
                });
            }

            if (data.assignedServiceIds !== undefined) {
                await tx.doctorService.deleteMany({ where: { doctorId: id } });
                if (data.assignedServiceIds.length > 0) {
                    await tx.doctorService.createMany({
                        data: data.assignedServiceIds.map((treatmentId) => ({ doctorId: id, treatmentId })),
                    });
                }
            }

            const workStart = data.workStart ?? existing.workStart;
            const workEnd = data.workEnd ?? existing.workEnd;
            const workingDays = data.workingDays ?? existing.workingDays;

            return tx.doctor.update({
                where: { id },
                data: {
                    ...(data.name !== undefined ? { name: data.name } : {}),
                    ...(data.role !== undefined ? { role: data.role } : {}),
                    ...(data.pmdcReg !== undefined ? { pmdcReg: data.pmdcReg || null } : {}),
                    ...(data.qualifications !== undefined ? { qualifications: data.qualifications } : {}),
                    ...(data.experience !== undefined ? { experience: data.experience } : {}),
                    ...(data.specialty !== undefined ? { specialty: data.specialty } : {}),
                    ...(data.operatory !== undefined ? { operatory: data.operatory } : {}),
                    ...(data.consultationFee !== undefined ? { consultationFee: data.consultationFee } : {}),
                    ...(data.image !== undefined ? { image: data.image || "/dr_sheriyaar.webp" } : {}),
                    workingDays,
                    workStart,
                    workEnd,
                    schedule: `${workingDays.split(",").slice(0, 2).join("–")} (${workStart}–${workEnd})`,
                    ...(data.breakStart !== undefined ? { breakStart: data.breakStart || null } : {}),
                    ...(data.breakEnd !== undefined ? { breakEnd: data.breakEnd || null } : {}),
                },
                include: {
                    user: { select: { id: true, email: true, phone: true, isActive: true, mustChangePassword: true } },
                    assignedServices: { select: { treatmentId: true } },
                },
            });
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "UPDATE_DOCTOR",
            entity: "Doctor",
            entityId: id,
            oldValue: {
                name: existing.name,
                email: existing.user?.email || null,
                specialty: existing.specialty,
                workingDays: existing.workingDays,
                workStart: existing.workStart,
                workEnd: existing.workEnd,
                assignedServiceIds: existing.assignedServices.map((s) => s.treatmentId),
            },
            newValue: {
                name: updated.name,
                email: updated.user?.email || null,
                specialty: updated.specialty,
                workingDays: updated.workingDays,
                workStart: updated.workStart,
                workEnd: updated.workEnd,
                assignedServiceIds: updated.assignedServices.map((s) => s.treatmentId),
            },
            ip: getIp(req),
        });

        return NextResponse.json({
            doctor: {
                ...updated,
                assignedServiceIds: updated.assignedServices.map((s) => s.treatmentId),
            },
        });
    } catch (err) {
        const msg = safeMessage(err, "Failed to update doctor.");
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
