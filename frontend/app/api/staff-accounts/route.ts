import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { staffCreateSchema } from "@/lib/validations/operations";
import { createStaffAccount, listStaffAccounts } from "@/lib/services/staffAccounts";

// Required role: ADMIN
export async function GET() {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const staff = await listStaffAccounts();
    return NextResponse.json({ staff });
}

// Required role: ADMIN (creates STAFF account only + 24h single-use invite link emailed to user)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json();
        const parsed = staffCreateSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid staff payload." },
                { status: 400 }
            );
        }
        const origin = req.headers.get("origin") || undefined;
        const result = await createStaffAccount(parsed.data, auth.user.id, origin);
        return NextResponse.json(result, { status: 201 });
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to create staff account";
        return NextResponse.json({ error: msg }, { status: 400 });
    }
}
