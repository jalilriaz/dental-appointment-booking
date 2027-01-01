import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorAvailabilitySchema } from "@/lib/validations/operations";
import {
    getDoctorAvailabilityWithAffected,
    notifyAffectedLeavePatients,
    updateDoctorLeave,
} from "@/lib/services/doctorLeave";

// Required role: ADMIN
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const data = await getDoctorAvailabilityWithAffected(new URL(req.url).searchParams.get("doctorId"));
    return NextResponse.json(data);
}

// Required role: ADMIN (updates Doctor.isActive or planned unavailable range)
export async function PATCH(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json();
        const parsed = doctorAvailabilitySchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid availability payload." },
                { status: 400 }
            );
        }
        const data = await updateDoctorLeave(parsed.data, auth.user.id);
        return NextResponse.json(data);
    } catch (err) {
        const msg = safeMessage(err, "Failed to update availability");
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}

// Required role: ADMIN (one-click notification dispatch to affected upcoming appointments)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const result = await notifyAffectedLeavePatients(auth.user.id, new URL(req.url).searchParams.get("doctorId"));
        return NextResponse.json(result);
    } catch (err) {
        const msg = safeMessage(err, "Failed to notify affected patients");
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
