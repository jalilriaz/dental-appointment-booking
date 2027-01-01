import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient } from "@/lib/auth/doctorScope";
import { beforeAfterToggleSchema } from "@/lib/validations/clinical-records";
import { createBeforeAfterRecord, updateBeforeAfterVisibility } from "@/lib/services/clinicalMedia";

// Required role: ADMIN or DOCTOR (own patients only)
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const patientId = new URL(req.url).searchParams.get("patientId");
    if (auth.user.role === "DOCTOR") {
        if (!auth.user.doctorId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        if (patientId && !(await doctorCanAccessPatient(auth.user.doctorId, patientId))) {
            return NextResponse.json({ error: "Forbidden: Not your patient." }, { status: 403 });
        }
    }

    const photos = await prisma.beforeAfterPhoto.findMany({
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
        include: { treatment: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
    });
    return NextResponse.json({ photos });
}

// Required role: ADMIN or DOCTOR (own patients only; uploads default to hasConsent=false, showOnWeb=false)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const form = await req.formData();
        const before = form.get("beforeFile");
        const after = form.get("afterFile");
        const patientId = String(form.get("patientId") || "");
        const title = String(form.get("title") || "").trim();
        const treatmentId = String(form.get("treatmentId") || "").trim() || null;
        const notes = String(form.get("notes") || "").trim() || null;

        if (!(before instanceof File) || !(after instanceof File) || !patientId || title.length < 2) {
            return NextResponse.json({ error: "Title, patient, before image, and after image are required." }, { status: 400 });
        }
        if (auth.user.role === "DOCTOR") {
            if (!auth.user.doctorId || !(await doctorCanAccessPatient(auth.user.doctorId, patientId))) {
                return NextResponse.json({ error: "Forbidden: Not your patient." }, { status: 403 });
            }
        }
        const photo = await createBeforeAfterRecord({
            patientId,
            treatmentId,
            title,
            notes,
            beforeBuffer: Buffer.from(await before.arrayBuffer()),
            afterBuffer: Buffer.from(await after.arrayBuffer()),
            actorUserId: auth.user.id,
        });
        return NextResponse.json({ photo }, { status: 201 });
    } catch (err) {
        const msg = safeMessage(err, "Failed to save before/after photos");
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}

// Required role: ADMIN (withdrawing consent forces showOnWeb=false)
export async function PATCH(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json();
        const parsed = beforeAfterToggleSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
        }
        const photo = await updateBeforeAfterVisibility({ ...parsed.data, actorUserId: auth.user.id });
        return NextResponse.json({ photo });
    } catch (err) {
        const msg = safeMessage(err, "Update failed");
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}
