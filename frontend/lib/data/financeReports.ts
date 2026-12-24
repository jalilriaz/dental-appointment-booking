import prisma from "@/lib/prisma";
import { getKarachiBoundsForDateKey } from "@/lib/karachi-date";
import { ALL_PAYMENT_METHODS } from "@/lib/constants/payment-methods";
import { calculateCashBasisProfit } from "@/lib/services/moneyMath";

export { getAgingReport } from "@/lib/data/agingReport";

export async function getProfitReport(startDateKey: string, endDateKey: string) {
    const startUtc = getKarachiBoundsForDateKey(startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(endDateKey).endUtc;

    const [payments, expenses, labOrdersRaw, activeDoctors, completedByDoctor] = await Promise.all([
        prisma.payment.findMany({
            where: { date: { gte: startUtc, lte: endUtc } },
            include: {
                appointment: {
                    select: {
                        doctor: { select: { id: true, name: true, specialty: true } },
                    },
                },
                patientTreatment: {
                    select: {
                        id: true,
                        patient: {
                            select: {
                                id: true,
                                name: true,
                                phone: true,
                                primaryDoctor: { select: { id: true, name: true, specialty: true } },
                            },
                        },
                        treatment: { select: { name: true } },
                    },
                },
                refunds: { where: { type: "REFUND" }, select: { amount: true } },
            },
            orderBy: { date: "desc" },
        }),
        prisma.expense.findMany({
            where: { deletedAt: null, expenseDate: { gte: startUtc, lte: endUtc } },
            select: { id: true, title: true, category: true, amount: true, method: true, vendor: true, notes: true, expenseDate: true },
            orderBy: { expenseDate: "desc" },
        }),
        prisma.labOrder.findMany({
            where: {
                status: { in: ["SENT", "IN_PROGRESS", "RECEIVED", "DELIVERED"] },
                cost: { gt: 0 },
                OR: [
                    { receivedDate: { gte: startUtc, lte: endUtc } },
                    { receivedDate: null, sentDate: { gte: startUtc, lte: endUtc } },
                ],
            },
            include: {
                patient: {
                    select: {
                        id: true,
                        name: true,
                        patientCode: true,
                        primaryDoctor: { select: { id: true, name: true, specialty: true } },
                    },
                },
                doctor: { select: { id: true, name: true, specialty: true } },
                appointment: {
                    select: {
                        doctor: { select: { id: true, name: true, specialty: true } },
                        treatment: { select: { name: true } },
                    },
                },
            },
        }),
        prisma.doctor.findMany({
            where: { isActive: true },
            select: { id: true, name: true, specialty: true },
            orderBy: [{ isLead: "desc" }, { name: "asc" }],
        }),
        prisma.appointment.groupBy({
            by: ["doctorId"],
            where: { status: "COMPLETED", startTime: { gte: startUtc, lte: endUtc } },
            _count: { _all: true },
        }),
    ]);

    const labOrdersSorted = [...labOrdersRaw].sort((a, b) => {
        const aTime = (a.receivedDate ?? a.sentDate).getTime();
        const bTime = (b.receivedDate ?? b.sentDate).getTime();
        return bTime - aTime;
    });

    let paymentsTotal = 0;
    let refundsTotal = 0;
    const byMethod = new Map<string, { payments: number; refunds: number }>();
    for (const m of ALL_PAYMENT_METHODS) byMethod.set(m.value, { payments: 0, refunds: 0 });

    const byDoctor = new Map<
        string,
        {
            doctorId: string | null;
            doctorName: string;
            specialty: string;
            completedVisits: number;
            payments: number;
            refunds: number;
            labCosts: number;
        }
    >();
    for (const doc of activeDoctors) {
        byDoctor.set(doc.id, {
            doctorId: doc.id,
            doctorName: doc.name,
            specialty: doc.specialty,
            completedVisits: 0,
            payments: 0,
            refunds: 0,
            labCosts: 0,
        });
    }
    for (const row of completedByDoctor) {
        const key = row.doctorId ?? "__unassigned__";
        const existing = byDoctor.get(key) ?? {
            doctorId: row.doctorId,
            doctorName: row.doctorId ? "Inactive Doctor" : "Unassigned",
            specialty: row.doctorId ? "Archived profile" : "No doctor linked",
            completedVisits: 0,
            payments: 0,
            refunds: 0,
            labCosts: 0,
        };
        existing.completedVisits += row._count._all;
        byDoctor.set(key, existing);
    }

    for (const p of payments) {
        const cur = byMethod.get(p.method) || { payments: 0, refunds: 0 };
        const doc = p.appointment?.doctor ?? p.patientTreatment.patient.primaryDoctor ?? null;
        const docKey = doc?.id ?? "__unassigned__";
        const docRow = byDoctor.get(docKey) ?? {
            doctorId: doc?.id ?? null,
            doctorName: doc?.name ?? "Unassigned",
            specialty: doc?.specialty ?? "No doctor linked",
            completedVisits: 0,
            payments: 0,
            refunds: 0,
            labCosts: 0,
        };

        if (p.type === "REFUND") {
            refundsTotal += p.amount;
            cur.refunds += p.amount;
            docRow.refunds += p.amount;
        } else {
            paymentsTotal += p.amount;
            cur.payments += p.amount;
            docRow.payments += p.amount;
        }
        byMethod.set(p.method, cur);
        byDoctor.set(docKey, docRow);
    }

    let labCostsTotal = 0;
    const byLabVendor = new Map<string, { labName: string; ordersCount: number; totalCost: number }>();
    for (const o of labOrdersSorted) {
        labCostsTotal += o.cost;
        const vendorKey = o.labName.trim().toLowerCase();
        const vendorCur = byLabVendor.get(vendorKey) ?? {
            labName: o.labName.trim(),
            ordersCount: 0,
            totalCost: 0,
        };
        vendorCur.ordersCount += 1;
        vendorCur.totalCost += o.cost;
        byLabVendor.set(vendorKey, vendorCur);

        const doc = o.doctor ?? o.appointment?.doctor ?? o.patient?.primaryDoctor ?? null;
        const docKey = doc?.id ?? "__unassigned__";
        const docRow = byDoctor.get(docKey) ?? {
            doctorId: doc?.id ?? null,
            doctorName: doc?.name ?? "Unassigned",
            specialty: doc?.specialty ?? "No doctor linked",
            completedVisits: 0,
            payments: 0,
            refunds: 0,
            labCosts: 0,
        };
        docRow.labCosts += o.cost;
        byDoctor.set(docKey, docRow);
    }

    let expensesTotal = 0;
    const byExpenseCategory = new Map<string, number>();
    for (const e of expenses) {
        expensesTotal += e.amount;
        byExpenseCategory.set(e.category, (byExpenseCategory.get(e.category) || 0) + e.amount);
    }

    const { netRevenue, profit } = calculateCashBasisProfit({
        paymentsTotal,
        refundsTotal,
        labCostsTotal,
        expensesTotal,
    });

    const doctorBreakdown = Array.from(byDoctor.entries())
        .filter(
            ([key, d]) =>
                key !== "__unassigned__" ||
                d.payments > 0 ||
                d.refunds > 0 ||
                d.labCosts > 0 ||
                d.completedVisits > 0
        )
        .map(([, d]) => {
            const net = d.payments - d.refunds;
            return { ...d, net, netAfterLab: net - d.labCosts };
        })
        .sort((a, b) => b.net - a.net || b.completedVisits - a.completedVisits || a.doctorName.localeCompare(b.doctorName));

    const labVendorBreakdown = Array.from(byLabVendor.values()).sort(
        (a, b) => b.totalCost - a.totalCost || a.labName.localeCompare(b.labName)
    );

    return {
        startDateKey,
        endDateKey,
        paymentsTotal,
        refundsTotal,
        netRevenue,
        labCostsTotal,
        labOrdersCount: labOrdersSorted.length,
        expensesTotal,
        profit,
        doctorBreakdown,
        labVendorBreakdown,
        labOrders: labOrdersSorted.map((o) => {
            const effectiveDate = o.receivedDate ?? o.sentDate;
            const doc = o.doctor ?? o.appointment?.doctor ?? o.patient?.primaryDoctor ?? null;
            return {
                id: o.id,
                effectiveDate: effectiveDate.toISOString(),
                dateBasis: o.receivedDate ? ("RECEIVED" as const) : ("SENT" as const),
                sentDate: o.sentDate.toISOString(),
                receivedDate: o.receivedDate ? o.receivedDate.toISOString() : null,
                deliveredDate: o.deliveredDate ? o.deliveredDate.toISOString() : null,
                status: o.status,
                labName: o.labName,
                workType: o.workType,
                toothNumbers: o.toothNumbers,
                shade: o.shade,
                notes: o.notes,
                cost: o.cost,
                patientId: o.patient?.id ?? o.patientId,
                patientName: o.patient?.name ?? "Patient",
                patientCode: o.patient?.patientCode ?? null,
                doctorName: doc?.name ?? null,
                treatmentName: o.appointment?.treatment?.name ?? null,
            };
        }),
        methodBreakdown: ALL_PAYMENT_METHODS.map((m) => {
            const vals = byMethod.get(m.value) || { payments: 0, refunds: 0 };
            return { method: m.value, label: m.label, ...vals, net: vals.payments - vals.refunds };
        }).filter((r) => r.payments > 0 || r.refunds > 0 || r.method === "CASH"),
        expenseBreakdown: Array.from(byExpenseCategory.entries())
            .map(([category, amount]) => ({ category, amount }))
            .sort((a, b) => b.amount - a.amount),
        recentExpenses: expenses.map((e) => ({
            id: e.id,
            date: e.expenseDate.toISOString(),
            title: e.title,
            category: e.category,
            method: e.method,
            vendor: e.vendor ?? null,
            notes: e.notes ?? null,
            amount: e.amount,
        })),
        recentPayments: payments.slice(0, 50).map((p) => {
            const doc = p.appointment?.doctor ?? p.patientTreatment.patient.primaryDoctor ?? null;
            return {
                id: p.id,
                date: p.date.toISOString(),
                type: p.type,
                method: p.method,
                amount: p.amount,
                notes: p.notes,
                patientId: p.patientTreatment.patient.id,
                patientName: p.patientTreatment.patient.name,
                treatmentName: p.patientTreatment.treatment.name,
                doctorName: doc?.name ?? null,
                refundedPaymentId: p.refundedPaymentId,
                priorRefunded: p.refunds.reduce((s, r) => s + r.amount, 0),
            };
        }),
    };
}
