import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import type { LabOrderStatus } from "@/src/generated/client";

export interface LabExpenseSyncInput {
    id: string;
    workType: string;
    labName: string;
    cost: number;
    status: LabOrderStatus;
    expenseId: string | null;
}

/**
 * Syncs a LabOrder's fee 1-to-1 with an Expense record (category LAB_FEES).
 * Uses the fee entry date (expenseDate on existing expense, or now() on create)
 * and enforces DailyClosing lock before creating, updating, or voiding.
 */
export async function syncLabExpense(
    order: LabExpenseSyncInput,
    actorUserId: string
): Promise<string | null> {
    const activeFee = order.status !== "CANCELLED" && order.cost > 0;

    if (activeFee) {
        if (order.expenseId) {
            const existing = await prisma.expense.findUnique({ where: { id: order.expenseId } });
            const targetDate = existing?.expenseDate || new Date();
            await assertDayNotClosed(targetDate);
            await prisma.expense.update({
                where: { id: order.expenseId },
                data: {
                    amount: order.cost,
                    vendor: order.labName,
                    title: `Lab fee: ${order.workType} (${order.labName})`,
                    deletedAt: null,
                },
            });
            await logFrontendAudit({
                userId: actorUserId,
                action: "UPDATE_LAB_EXPENSE",
                entity: "Expense",
                entityId: order.expenseId,
                details: { labOrderId: order.id, previousAmount: existing?.amount ?? 0, newAmount: order.cost },
            });
            return order.expenseId;
        }

        const entryDate = new Date();
        await assertDayNotClosed(entryDate);
        const expense = await prisma.expense.create({
            data: {
                title: `Lab fee: ${order.workType} (${order.labName})`,
                category: "LAB_FEES",
                amount: order.cost,
                expenseDate: entryDate,
                vendor: order.labName,
                notes: `Linked to lab order ${order.id}`,
                recordedById: actorUserId,
            },
        });
        await prisma.labOrder.update({ where: { id: order.id }, data: { expenseId: expense.id } });
        await logFrontendAudit({
            userId: actorUserId,
            action: "CREATE_LAB_EXPENSE",
            entity: "Expense",
            entityId: expense.id,
            details: { labOrderId: order.id, amount: order.cost },
        });
        return expense.id;
    }

    if (order.expenseId) {
        const existing = await prisma.expense.findUnique({ where: { id: order.expenseId } });
        if (existing && !existing.deletedAt) {
            await assertDayNotClosed(existing.expenseDate);
            await prisma.expense.update({
                where: { id: order.expenseId },
                data: { deletedAt: new Date() },
            });
            await logFrontendAudit({
                userId: actorUserId,
                action: "VOID_LAB_EXPENSE",
                entity: "Expense",
                entityId: order.expenseId,
                details: { labOrderId: order.id, voidedAmount: existing.amount, reason: order.status === "CANCELLED" ? "LAB_CANCELLED" : "FEE_ZEROED" },
            });
        }
    }
    return order.expenseId;
}
