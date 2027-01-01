import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient, requireDoctorContext } from "@/lib/auth/doctorScope";
import { labOrderUpdateSchema } from "@/lib/validations/polish";
import { deleteLabOrder, UNASSIGNED_LAB_LABEL, updateLabOrder } from "@/lib/services/labOrders";

// Required role:
// - ADMIN: full edits including optional cost & vendor reassignment
// - STAFF: status updates, vendor assignment on REQUESTED dispatch, and optional lab cost on dispatch / receive / edit
// - DOCTOR: manage own patient lab orders (edit specs, dispatch/receive with optional lab cost, cancel REQUESTED, mark RECEIVED as DELIVERED or IN_PROGRESS)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "STAFF", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const { id } = await params;
        const parsed = labOrderUpdateSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab update." }, { status: 400 });
        }

        const existing = await prisma.labOrder.findUnique({
            where: { id },
            select: {
                id: true,
                status: true,
                labName: true,
                doctorId: true,
                patientId: true,
            },
        });
        if (!existing) {
            return NextResponse.json({ error: "Lab order not found." }, { status: 404 });
        }

        const targetStatus = parsed.data.status;
        const nextLabName = parsed.data.labName?.trim() ?? existing.labName;

        if (targetStatus === "SENT" && (!nextLabName || nextLabName === UNASSIGNED_LAB_LABEL || nextLabName.length < 2)) {
            return NextResponse.json(
                { error: "Enter the dental lab vendor name before dispatching." },
                { status: 400 }
            );
        }

        if (auth.user.role === "DOCTOR") {
            const ctx = await requireDoctorContext();
            if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

            const ownsOrder =
                existing.doctorId === ctx.doctorId ||
                (existing.doctorId === null && (await doctorCanAccessPatient(ctx.doctorId, existing.patientId)));
            if (!ownsOrder) {
                return NextResponse.json({ error: "Forbidden: You can only manage your own patient lab cases." }, { status: 403 });
            }

            if (existing.status === "CANCELLED") {
                return NextResponse.json({ error: "Cancelled lab orders cannot be modified." }, { status: 400 });
            }

            if (parsed.data.labName !== undefined) {
                const canAssignLab = existing.status === "REQUESTED" || existing.labName === UNASSIGNED_LAB_LABEL;
                if (!canAssignLab && parsed.data.labName.trim() !== existing.labName) {
                    return NextResponse.json({ error: "Only clinic admin can reassign an already-dispatched lab vendor." }, { status: 403 });
                }
            }

            if (targetStatus) {
                if (existing.status === "REQUESTED") {
                    if (!["REQUESTED", "SENT", "CANCELLED"].includes(targetStatus)) {
                        return NextResponse.json(
                            { error: "Pending lab requests must be dispatched before receiving or seating." },
                            { status: 400 }
                        );
                    }
                } else if (existing.status === "SENT" || existing.status === "IN_PROGRESS") {
                    if (!["SENT", "IN_PROGRESS", "RECEIVED"].includes(targetStatus)) {
                        return NextResponse.json(
                            { error: "Dispatched lab orders must be marked received before chairside seating." },
                            { status: 400 }
                        );
                    }
                } else if (existing.status === "RECEIVED") {
                    if (!["RECEIVED", "DELIVERED", "IN_PROGRESS"].includes(targetStatus)) {
                        return NextResponse.json(
                            { error: "Received lab work may be marked Seated (DELIVERED) or returned for Adjustment (IN_PROGRESS)." },
                            { status: 400 }
                        );
                    }
                } else if (existing.status === "DELIVERED" && targetStatus !== "DELIVERED") {
                    return NextResponse.json(
                        { error: "Seated lab orders are finalized. Contact clinic admin for status reversal." },
                        { status: 400 }
                    );
                }
            }

            const { cost: _ignoredCost, ...doctorPayload } = parsed.data;
            const order = await updateLabOrder(id, doctorPayload, auth.user.id);
            const { cost: _cost, ...doctorOrder } = order;
            return NextResponse.json({ order: doctorOrder });
        }

        if (auth.user.role !== "ADMIN") {
            if (existing.status === "CANCELLED") {
                return NextResponse.json({ error: "Cancelled lab orders cannot be modified." }, { status: 400 });
            }
            if (parsed.data.labName !== undefined) {
                const canAssignLab = existing.status === "REQUESTED" || existing.labName === UNASSIGNED_LAB_LABEL;
                if (!canAssignLab && parsed.data.labName.trim() !== existing.labName) {
                    return NextResponse.json({ error: "Only clinic admin can change an already-assigned lab vendor." }, { status: 403 });
                }
            }
        }

        const order = await updateLabOrder(id, parsed.data, auth.user.id);
        return NextResponse.json({ order });
    } catch (err) {
        return NextResponse.json({ error: safeMessage(err, "Update failed") }, { status: 400 });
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
