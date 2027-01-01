import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { resetStaffPasswordByAdmin } from "@/lib/services/staffAccounts";

// Required role: ADMIN (generates 24h single-use hashed password reset link, emails user, invalidates sessions)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const result = await resetStaffPasswordByAdmin(id, auth.user.id);
        return NextResponse.json(result);
    } catch (err) {
        const msg = safeMessage(err, "Password reset failed");
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}
