import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorAvailabilitySchema } from "@/lib/validations/operations";

async function resolveDoctorForUser(userId: string) {
    return (
        (await prisma.doctor.findFirst({ where: { userId } })) ||
        (await prisma.doctor.findFirst({ where: { isLead: true, isActive: true } }))
    );
}

// Required role: DOCTOR
export async function GET() {
    const auth = await requireActionRole(["DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const doc = await resolveDoctorForUser(auth.user.id);
    if (!doc) return NextResponse.json({ error: "Doctor profile not found." }, { status: 404 });

    const now = new Date();
    const affected =
        doc.unavailableFrom && doc.unavailableTo
            ? await prisma.appointment.findMany({
                  where: {
                      doctorId: doc.id,
                      startTime: { gte: doc.unavailableFrom > now ? doc.unavailableFrom : now, lte: doc.unavailableTo },
                      status: { in: ["SCHEDULED", "RESCHEDULED"] },
                  },
                  select: { id: true, startTime: true, patient: { select: { name: true, phone: true } }, treatment: { select: { name: true } } },
                  orderBy: { startTime: "asc" },
              })
            : [];

    return NextResponse.json({
        doctor: {
            id: doc.id,
            name: doc.name,
            workDayStart: doc.workDayStart,
            workDayEnd: doc.workDayEnd,
            weeklyWorkingDays: doc.weeklyWorkingDays,
            isActive: doc.isActive,
            unavailableFrom: doc.unavailableFrom ? doc.unavailableFrom.toISOString().slice(0, 10) : "",
            unavailableTo: doc.unavailableTo ? doc.unavailableTo.toISOString().slice(0, 10) : "",
            unavailableReason: doc.unavailableReason || "",
        },
        affectedCount: affected.length,
        affectedAppointments: affected,
    });
}

// Required role: DOCTOR (updates own leave dates & reason)
export async function PATCH(req: Request) {
    const auth = await requireActionRole(["DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const parsed = doctorAvailabilitySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid schedule payload." }, { status: 400 });

    const doc = await resolveDoctorForUser(auth.user.id);
    if (!doc) return NextResponse.json({ error: "Doctor profile not found." }, { status: 404 });

    const fromDate = parsed.data.unavailableFrom ? new Date(`${parsed.data.unavailableFrom}T00:00:00+05:00`) : null;
    const toDate = parsed.data.unavailableTo ? new Date(`${parsed.data.unavailableTo}T23:59:59+05:00`) : null;
    if (fromDate && toDate && fromDate > toDate) {
        return NextResponse.json({ error: "Leave start date must be before end date." }, { status: 400 });
    }

    await prisma.doctor.update({
        where: { id: doc.id },
        data: {
            isActive: parsed.data.isActive,
            unavailableFrom: fromDate,
            unavailableTo: toDate,
            unavailableReason: parsed.data.unavailableReason?.trim() || null,
        },
    });
    await logFrontendAudit({
        userId: auth.user.id,
        action: "UPDATE_DOCTOR_LEAVE",
        entity: "Doctor",
        entityId: doc.id,
        details: { from: parsed.data.unavailableFrom || null, to: parsed.data.unavailableTo || null, reason: parsed.data.unavailableReason || null },
    });

    return GET();
}
