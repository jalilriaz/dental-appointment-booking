import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import { syncLabExpense } from "@/lib/services/labExpenseSync";
import type { LabOrderStatus } from "@/src/generated/client";

const ALLOWED_LAB_TRANSITIONS: Record<LabOrderStatus, LabOrderStatus[]> = {
    SENT: ["IN_PROGRESS", "RECEIVED", "CANCELLED"],
    IN_PROGRESS: ["RECEIVED", "CANCELLED"],
    RECEIVED: ["DELIVERED", "CANCELLED"],
    DELIVERED: [],
    CANCELLED: [],
};

export async function listLabOrders(statusFilter?: string) {
    return prisma.labOrder.findMany({
        where: statusFilter && statusFilter !== "ALL" ? { status: statusFilter as LabOrderStatus } : undefined,
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
            appointment: { select: { id: true, startTime: true } },
        },
        orderBy: [{ status: "asc" }, { expectedDate: "asc" }, { createdAt: "desc" }],
        take: 200,
    });
}

export async function createLabOrder(
    input: {
        patientId: string;
        appointmentId?: string | null;
        doctorId?: string | null;
        labName: string;
        workType: string;
        toothNumbers?: string | null;
        cost: number;
        sentDate?: string | null;
        expectedDate?: string | null;
        status?: LabOrderStatus;
    },
    actorUserId: string
) {
    if (input.cost > 0 && input.status !== "CANCELLED") {
        await assertDayNotClosed(new Date());
    }
    const resolvedDoctorId =
        input.doctorId ||
        (await prisma.doctor.findFirst({ where: { isLead: true, isActive: true }, select: { id: true } }))?.id ||
        (await prisma.doctor.findFirst({ where: { isActive: true }, select: { id: true } }))?.id ||
        null;

    const order = await prisma.labOrder.create({
        data: {
            patientId: input.patientId,
            appointmentId: input.appointmentId || null,
            doctorId: resolvedDoctorId,
            labName: input.labName.trim(),
            workType: input.workType.trim(),
            toothNumbers: input.toothNumbers?.trim() || null,
            cost: input.cost,
            status: input.status || "SENT",
            sentDate: input.sentDate ? new Date(`${input.sentDate}T12:00:00+05:00`) : new Date(),
            expectedDate: input.expectedDate ? new Date(`${input.expectedDate}T12:00:00+05:00`) : null,
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
        },
    });

    const expenseId = await syncLabExpense(order, actorUserId);
    await logFrontendAudit({
        userId: actorUserId,
        action: "CREATE_LAB_ORDER",
        entity: "LabOrder",
        entityId: order.id,
        details: { labName: order.labName, workType: order.workType, cost: order.cost, status: order.status },
    });
    return { ...order, expenseId };
}

export async function updateLabOrder(
    id: string,
    input: {
        status?: LabOrderStatus;
        labName?: string;
        workType?: string;
        toothNumbers?: string | null;
        cost?: number;
        expectedDate?: string | null;
    },
    actorUserId: string
) {
    const existing = await prisma.labOrder.findUnique({ where: { id }, include: { expense: true } });
    if (!existing) throw new Error("Lab order not found");

    if (input.status && input.status !== existing.status) {
        const allowed = ALLOWED_LAB_TRANSITIONS[existing.status] || [];
        if (!allowed.includes(input.status)) {
            throw new Error(`Cannot change lab order status from ${existing.status} to ${input.status}.`);
        }
    }
    if (input.cost !== undefined || (input.status === "CANCELLED" && existing.expenseId)) {
        await assertDayNotClosed(existing.expense?.expenseDate || new Date());
    }

    const now = new Date();
    const order = await prisma.labOrder.update({
        where: { id },
        data: {
            ...(input.status ? { status: input.status } : {}),
            ...(input.status === "RECEIVED" ? { receivedDate: now } : {}),
            ...(input.status === "DELIVERED" ? { deliveredDate: now } : {}),
            ...(input.labName !== undefined ? { labName: input.labName.trim() } : {}),
            ...(input.workType !== undefined ? { workType: input.workType.trim() } : {}),
            ...(input.toothNumbers !== undefined ? { toothNumbers: input.toothNumbers?.trim() || null } : {}),
            ...(input.cost !== undefined ? { cost: input.cost } : {}),
            ...(input.expectedDate !== undefined
                ? { expectedDate: input.expectedDate ? new Date(`${input.expectedDate}T12:00:00+05:00`) : null }
                : {}),
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
        },
    });

    await syncLabExpense(order, actorUserId);
    await logFrontendAudit({
        userId: actorUserId,
        action: "UPDATE_LAB_ORDER",
        entity: "LabOrder",
        entityId: id,
        details: { previousStatus: existing.status, status: order.status, costChanged: input.cost !== undefined },
    });
    return order;
}

export async function deleteLabOrder(id: string, actorUserId: string) {
    const existing = await prisma.labOrder.findUnique({ where: { id }, include: { expense: true } });
    if (existing?.expense && !existing.expense.deletedAt) {
        await assertDayNotClosed(existing.expense.expenseDate);
        await prisma.expense.update({ where: { id: existing.expense.id }, data: { deletedAt: new Date() } });
    }
    await prisma.labOrder.delete({ where: { id } });
    await logFrontendAudit({ userId: actorUserId, action: "DELETE_LAB_ORDER", entity: "LabOrder", entityId: id });
}
