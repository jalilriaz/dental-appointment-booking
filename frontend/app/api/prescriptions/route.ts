import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient } from "@/lib/auth/doctorScope";
import { prescriptionSchema } from "@/lib/validations/clinical-records";
import { createPrescription } from "@/lib/services/prescriptions";

// Required role: ADMIN, STAFF (view & print), or DOCTOR (own patients only)
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const patientId = new URL(req.url).searchParams.get("patientId");
    if (auth.user.role === "DOCTOR") {
        if (!auth.user.doctorId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        if (patientId && !(await doctorCanAccessPatient(auth.user.doctorId, patientId))) {
            return NextResponse.json({ error: "Forbidden: Not your patient." }, { status: 403 });
        }
    }

    const prescriptions = await prisma.prescription.findMany({
        where: {
            ...(patientId ? { patientId } : {}),
            ...(auth.user.role === "DOCTOR" && auth.user.doctorId
                ? {
                      patient: {
                          OR: [
                              { primaryDoctorId: auth.user.doctorId },
                              { appointments: { some: { doctorId: auth.user.doctorId } } },
                          ],
                      },
                  }
                : {}),
        },
        include: { prescribedBy: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
    });
    return NextResponse.json({ prescriptions });
}

// Required role: ADMIN or DOCTOR (own patients only; STAFF receives 403)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json();
        const parsed = prescriptionSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid prescription payload." },
                { status: 400 }
            );
        }
        if (auth.user.role === "DOCTOR") {
            if (!auth.user.doctorId || !(await doctorCanAccessPatient(auth.user.doctorId, parsed.data.patientId))) {
                return NextResponse.json({ error: "Forbidden: Not your patient." }, { status: 403 });
            }
        }
        const res = await createPrescription(parsed.data, auth.user.id);
        if (!res.success) {
            return NextResponse.json({ error: res.error, warnings: res.warnings }, { status: res.status });
        }
        return NextResponse.json(res, { status: 201 });
    } catch (err) {
        const msg = safeMessage(err, "Failed to create prescription");
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}
