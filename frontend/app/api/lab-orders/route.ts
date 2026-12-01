import { NextResponse } from "next/server";
import { isAdminWorkspaceRole, requireActionRole } from "@/lib/auth/permissions";
import { labOrderCreateSchema } from "@/lib/validations/polish";
import { createLabOrder, listLabOrders } from "@/lib/services/labOrders";

// Required role: ADMIN, DOCTOR, or STAFF (lab fees visible to ADMIN only)
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const status = new URL(req.url).searchParams.get("status") || "ALL";
    const isAdmin = isAdminWorkspaceRole(auth.user);
    const rawOrders = await listLabOrders(status);
    const orders = rawOrders.map((o) => ({ ...o, cost: isAdmin ? o.cost : null }));
    return NextResponse.json({ orders });
}

// Required role: ADMIN, DOCTOR, or STAFF (cost editable by ADMIN only)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const parsed = labOrderCreateSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab order." }, { status: 400 });
        }
        const isAdmin = isAdminWorkspaceRole(auth.user);
        const payload = isAdmin ? parsed.data : { ...parsed.data, cost: 0 };
        const order = await createLabOrder(payload, auth.user.id);
        return NextResponse.json({ order: { ...order, cost: isAdmin ? order.cost : null } }, { status: 201 });
    } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to create lab order" }, { status: 400 });
    }
}
