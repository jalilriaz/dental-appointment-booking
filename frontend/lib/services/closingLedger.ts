import prisma from "@/lib/prisma";
import { getKarachiBoundsForDateKey } from "@/lib/karachi-date";

export async function computeDayLedger(dateKey: string) {
    const { startUtc, endUtc, closingDateUtc } = getKarachiBoundsForDateKey(dateKey);
    const [payments, expenses, existing, prevClosing] = await Promise.all([
        prisma.payment.findMany({
            where: { date: { gte: startUtc, lte: endUtc } },
            select: {
                id: true,
                date: true,
                amount: true,
                type: true,
                method: true,
                notes: true,
                patientTreatment: {
                    select: {
                        patient: { select: { name: true, patientCode: true } },
                        treatment: { select: { name: true } },
                    },
                },
            },
            orderBy: { date: "desc" },
        }),
        prisma.expense.findMany({
            where: { deletedAt: null, expenseDate: { gte: startUtc, lte: endUtc } },
            select: { id: true, title: true, category: true, vendor: true, amount: true, method: true, expenseDate: true },
            orderBy: { expenseDate: "desc" },
        }),
        prisma.dailyClosing.findUnique({
            where: { closingDate: closingDateUtc },
            include: {
                submittedBy: { select: { name: true } },
                approvedBy: { select: { name: true } },
                reopenedBy: { select: { name: true } },
            },
        }),
        prisma.dailyClosing.findFirst({
            where: { closingDate: { lt: closingDateUtc }, status: "APPROVED" },
            orderBy: { closingDate: "desc" },
            select: { actualCash: true },
        }),
    ]);

    const totals = {
        cashCollected: 0, cardCollected: 0, onlineCollected: 0,
        bankTransferCollected: 0, jazzcashCollected: 0, easypaisaCollected: 0,
        refundsTotal: 0, cashRefundsTotal: 0, expensesTotal: 0, cashExpensesTotal: 0,
    };
    const cashTransactions: Array<{
        id: string;
        date: string;
        kind: "PAYMENT" | "REFUND" | "EXPENSE";
        label: string;
        sublabel: string | null;
        amount: number;
    }> = [];

    for (const p of payments) {
        if (p.type === "REFUND") {
            totals.refundsTotal += p.amount;
            if (p.method === "CASH") {
                totals.cashRefundsTotal += p.amount;
                const pName = p.patientTreatment?.patient?.name || "Patient";
                const pCode = p.patientTreatment?.patient?.patientCode ? `#${p.patientTreatment.patient.patientCode} ` : "";
                cashTransactions.push({
                    id: p.id,
                    date: p.date.toISOString(),
                    kind: "REFUND",
                    label: `${pCode}${pName}`.trim(),
                    sublabel: p.patientTreatment?.treatment?.name || p.notes || "Cash refund",
                    amount: p.amount,
                });
            }
        } else {
            if (p.method === "CASH") {
                totals.cashCollected += p.amount;
                const pName = p.patientTreatment?.patient?.name || "Patient";
                const pCode = p.patientTreatment?.patient?.patientCode ? `#${p.patientTreatment.patient.patientCode} ` : "";
                cashTransactions.push({
                    id: p.id,
                    date: p.date.toISOString(),
                    kind: "PAYMENT",
                    label: `${pCode}${pName}`.trim(),
                    sublabel: p.patientTreatment?.treatment?.name || p.notes || "Cash payment",
                    amount: p.amount,
                });
            }
            else if (p.method === "CARD") totals.cardCollected += p.amount;
            else if (p.method === "BANK_TRANSFER") totals.bankTransferCollected += p.amount;
            else if (p.method === "JAZZCASH") totals.jazzcashCollected += p.amount;
            else if (p.method === "EASYPAISA") totals.easypaisaCollected += p.amount;
            else totals.onlineCollected += p.amount;
        }
    }
    for (const e of expenses) {
        totals.expensesTotal += e.amount;
        if (e.method === "CASH") {
            totals.cashExpensesTotal += e.amount;
            cashTransactions.push({
                id: e.id,
                date: e.expenseDate.toISOString(),
                kind: "EXPENSE",
                label: e.title,
                sublabel: e.vendor ? `${e.category} · ${e.vendor}` : e.category,
                amount: e.amount,
            });
        }
    }

    cashTransactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return { dateKey, closingDateUtc, totals, cashTransactions, defaultOpeningCash: prevClosing?.actualCash ?? 0, existing };
}
