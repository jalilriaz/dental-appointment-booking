import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { resetStaffPasswordByAdmin } from "@/lib/services/staffAccounts";

// Required role: ADMIN (generates 24h single-use hashed password reset link, emails user, invalidates sessions)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const origin = req.headers.get("origin") || undefined;
        const result = await resetStaffPasswordByAdmin(id, auth.user.id, origin);
        return NextResponse.json(result);
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Password reset failed";
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}
