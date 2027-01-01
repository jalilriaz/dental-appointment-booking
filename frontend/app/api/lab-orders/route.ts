import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient, requireDoctorContext } from "@/lib/auth/doctorScope";
import { labOrderCreateSchema } from "@/lib/validations/polish";
import { createLabOrder, listLabOrders, listPaginatedLabOrders, UNASSIGNED_LAB_LABEL } from "@/lib/services/labOrders";

// Required role: ADMIN, STAFF (all clinic lab orders) or DOCTOR (own scoped lab orders)
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const url = new URL(req.url);
    const status = url.searchParams.get("status") || "ALL";
    const search = url.searchParams.get("search") || undefined;
    const page = url.searchParams.get("page");
    const pageSize = url.searchParams.get("pageSize");

    let doctorId: string | undefined;
    if (auth.user.role === "DOCTOR") {
        const ctx = await requireDoctorContext();
        if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
        doctorId = ctx.doctorId;
    }

    if (page !== null || pageSize !== null || search !== undefined) {
        const result = await listPaginatedLabOrders({ status, search, doctorId, page, pageSize });
        const mappedItems = result.items.map((o) => ({
            id: o.id,
            patientId: o.patientId,
            patientName: o.patient?.name || "Patient",
            patientPhone: o.patient?.phone || null,
            patientCode: o.patient?.patientCode ?? null,
            doctorId: o.doctorId || null,
            doctorName: o.doctor?.name || null,
            appointmentId: o.appointmentId || null,
            linkedTreatmentName: o.appointment?.treatment?.name || null,
            labName: o.labName,
            workType: o.workType,
            toothNumbers: o.toothNumbers,
            shade: o.shade,
            cost: auth.user.role === "DOCTOR" ? 0 : o.cost,
            status: o.status,
            sentDate: o.sentDate.toISOString(),
            expectedDate: o.expectedDate ? o.expectedDate.toISOString() : null,
            receivedDate: o.receivedDate ? o.receivedDate.toISOString() : null,
            deliveredDate: o.deliveredDate ? o.deliveredDate.toISOString() : null,
            notes: o.notes,
        }));
        return NextResponse.json({ ...result, items: mappedItems });
    }

    if (doctorId) {
        const orders = await listLabOrders(status, doctorId);
        return NextResponse.json({
            orders: orders.map(({ cost: _cost, ...rest }) => rest),
        });
    }

    const orders = await listLabOrders(status);
    return NextResponse.json({ orders });
}

// Required role: ADMIN, STAFF, or DOCTOR (optional lab cost >= 0 allowed for all three roles; DOCTOR scoped to own patients)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF", "DOCTOR"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const parsed = labOrderCreateSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid lab order." }, { status: 400 });
        }

        const optionalCost = parsed.data.cost ?? 0;

        if (auth.user.role === "DOCTOR") {
            const ctx = await requireDoctorContext();
            if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

            const allowed = await doctorCanAccessPatient(ctx.doctorId, parsed.data.patientId);
            if (!allowed) {
                return NextResponse.json({ error: "Forbidden: You can only request lab work for your own patients." }, { status: 403 });
            }

            const order = await createLabOrder(
                {
                    ...parsed.data,
                    doctorId: ctx.doctorId,
                    labName: parsed.data.labName?.trim() || UNASSIGNED_LAB_LABEL,
                    cost: 0,
                    status: "REQUESTED",
                },
                auth.user.id
            );
            const { cost: _cost, ...doctorOrder } = order;
            return NextResponse.json({ order: doctorOrder }, { status: 201 });
        }

        const labName = parsed.data.labName?.trim() || "";
        if (labName.length < 2) {
            return NextResponse.json({ error: "Dental lab name is required." }, { status: 400 });
        }

        const order = await createLabOrder(
            {
                ...parsed.data,
                labName,
                cost: optionalCost,
                status: "SENT",
            },
            auth.user.id
        );

        return NextResponse.json({ order }, { status: 201 });
    } catch (err) {
        return NextResponse.json({ error: safeMessage(err, "Failed to create lab order") }, { status: 400 });
    }
}
