import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { isAdminWorkspaceRole, requireActionRole } from "@/lib/auth/permissions";
import { labOrderUpdateSchema } from "@/lib/validations/polish";
import { deleteLabOrder, updateLabOrder } from "@/lib/services/labOrders";

// Required role: ADMIN, DOCTOR, or STAFF (DOCTOR/STAFF limited to status updates; ADMIN full edits incl. cost/labName)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const parsed = labOrderUpdateSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab update." }, { status: 400 });
        }
        const isAdmin = isAdminWorkspaceRole(auth.user);
        if (!isAdmin && (parsed.data.cost !== undefined || parsed.data.labName !== undefined)) {
            return NextResponse.json({ error: "Only clinic admin can modify lab pricing or vendor." }, { status: 403 });
        }
        if (!isAdmin && parsed.data.status === "CANCELLED") {
            const existing = await prisma.labOrder.findUnique({ where: { id }, select: { cost: true } });
            if (existing && existing.cost > 0) {
                return NextResponse.json({ error: "Only clinic admin can cancel a lab order that has a recorded lab fee." }, { status: 403 });
            }
        }
        const order = await updateLabOrder(id, parsed.data, auth.user.id);
        return NextResponse.json({ order: { ...order, cost: isAdmin ? order.cost : null } });
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Update failed";
        return NextResponse.json({ error: msg }, { status: msg.includes("closed and locked") ? 409 : 400 });
    }
}

// Required role: ADMIN
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const { id } = await params;
    await deleteLabOrder(id, auth.user.id);
    return NextResponse.json({ success: true });
}
