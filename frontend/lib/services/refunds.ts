import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import {
    calculatePlanFinancialState,
    validateRefundEligibility,
} from "@/lib/services/moneyMath";
import { DUPLICATE_WINDOW_MS, lockPatientMoney, MoneyRuleError } from "@/lib/services/moneyGuards";
import type { PaymentMethodValue } from "@/lib/constants/payment-methods";

export interface IssueRefundInput {
    refundedPaymentId: string;
    amount: number;
    method: PaymentMethodValue;
    notes: string;
    actorUserId: string;
}

export async function issueRefund(input: IssueRefundInput) {
    const now = new Date();
    await assertDayNotClosed(now);

    const target = await prisma.payment.findUnique({
        where: { id: input.refundedPaymentId },
        select: { patientTreatment: { select: { patientId: true } } },
    });
    if (!target) {
        return { success: false as const, status: 404, error: "Original payment not found." };
    }

    // Limits are read and the refund written under one lock, so two desks cannot both pass
    const run = () => prisma.$transaction(async (tx) => {
        await lockPatientMoney(tx, target.patientTreatment.patientId);

        const original = await tx.payment.findUniqueOrThrow({
            where: { id: input.refundedPaymentId },
            include: {
                refunds: { where: { type: "REFUND" }, select: { amount: true, date: true } },
                patientTreatment: {
                    select: {
                        id: true,
                        totalCost: true,
                        patientId: true,
                        treatment: { select: { name: true } },
                        payments: { select: { amount: true, type: true } },
                    },
                },
            },
        });

        const priorRefunded = original.refunds.reduce((s, r) => s + r.amount, 0);
        const check = validateRefundEligibility({
            originalType: original.type,
            originalAmount: original.amount,
            priorRefundedTotal: priorRefunded,
            requestedAmount: input.amount,
        });
        if (!check.ok) throw new MoneyRuleError(check.error || "Invalid refund.");
        const since = now.getTime() - DUPLICATE_WINDOW_MS;
        if (original.refunds.some((r) => r.amount === input.amount && r.date.getTime() > since)) {
            throw new MoneyRuleError("This refund was just issued. Refresh to see it.", 409);
        }

        const refund = await tx.payment.create({
            data: {
                amount: input.amount,
                type: "REFUND",
                method: input.method,
                date: now,
                notes: input.notes.trim(),
                refundedPaymentId: original.id,
                patientTreatmentId: original.patientTreatmentId,
                appointmentId: original.appointmentId,
                invoiceId: original.invoiceId,
                recordedById: input.actorUserId,
            },
        });

        if (original.appointmentId) {
            const apt = await tx.appointment.findUnique({
                where: { id: original.appointmentId },
                select: { amountPaid: true },
            });
            if (apt) {
                await tx.appointment.update({
                    where: { id: original.appointmentId },
                    data: { amountPaid: Math.max(0, (apt.amountPaid || 0) - input.amount) },
                });
            }
        }

        if (original.invoiceId) {
            const invoice = await tx.invoice.findUniqueOrThrow({
                where: { id: original.invoiceId },
                select: { grandTotal: true, paidAmount: true },
            });
            const paidAmount = Math.max(0, invoice.paidAmount - input.amount);
            const dueAmount = Math.max(0, invoice.grandTotal - paidAmount);
            await tx.invoice.update({
                where: { id: original.invoiceId },
                data: {
                    paidAmount,
                    dueAmount,
                    advanceAmount: Math.max(0, paidAmount - invoice.grandTotal),
                    status: dueAmount === 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID",
                },
            });
        }

        const ledger = [
            ...original.patientTreatment.payments.map((p) => ({
                amount: p.amount,
                type: p.type as "PAYMENT" | "REFUND",
            })),
            { amount: input.amount, type: "REFUND" as const },
        ];
        const fin = calculatePlanFinancialState(original.patientTreatment.totalCost, ledger);

        await tx.patientTreatment.update({
            where: { id: original.patientTreatmentId },
            data: {
                financialStatus: fin.financialStatus,
                status: fin.financialStatus === "FULLY_PAID" ? "FULLY_PAID" : "ONGOING",
            },
        });

        return { refund, fin, original };
    });

    let updated: Awaited<ReturnType<typeof run>>;
    try {
        updated = await run();
    } catch (err) {
        if (err instanceof MoneyRuleError) return { success: false as const, status: err.status, error: err.message };
        throw err;
    }
    const { original } = updated;

    await logFrontendAudit({
        userId: input.actorUserId,
        action: "ISSUE_REFUND",
        entity: "Payment",
        entityId: updated.refund.id,
        details: {
            refundedPaymentId: original.id,
            patientId: original.patientTreatment.patientId,
            amount: input.amount,
            method: input.method,
            reason: input.notes.trim(),
            newRemainingBalance: updated.fin.remainingBalance,
        },
    });

    return { success: true as const, refund: updated.refund, financials: updated.fin };
}
