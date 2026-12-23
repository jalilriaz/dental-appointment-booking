import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { labOrderUpdateSchema } from "@/lib/validations/polish";
import { deleteLabOrder, UNASSIGNED_LAB_LABEL, updateLabOrder } from "@/lib/services/labOrders";

// Required role: ADMIN or STAFF (STAFF: status updates + assigning labName on REQUESTED dispatch; ADMIN: full edits including cost)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const parsed = labOrderUpdateSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab update." }, { status: 400 });
        }

        if (auth.user.role !== "ADMIN") {
            if (parsed.data.cost !== undefined) {
                return NextResponse.json({ error: "Only clinic admin can modify lab pricing." }, { status: 403 });
            }
            if (parsed.data.labName !== undefined) {
                const existing = await prisma.labOrder.findUnique({
                    where: { id },
                    select: { status: true, labName: true },
                });
                if (!existing) {
                    return NextResponse.json({ error: "Lab order not found." }, { status: 404 });
                }
                const canAssignLab = existing.status === "REQUESTED" || existing.labName === UNASSIGNED_LAB_LABEL;
                if (!canAssignLab) {
                    return NextResponse.json({ error: "Only clinic admin can change an already-assigned lab vendor." }, { status: 403 });
                }
            }
        }

        const order = await updateLabOrder(id, parsed.data, auth.user.id);
        return NextResponse.json({
            order: auth.user.role === "ADMIN" ? order : { ...order, cost: 0 },
        });
    } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Update failed" }, { status: 400 });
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
