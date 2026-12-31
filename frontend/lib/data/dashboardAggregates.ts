import {
    formatKarachiDate,
    getKarachiDateKey,
    getKarachiDayBounds,
    getKarachiMonthBounds,
} from "@/lib/format";
import type {
    ChartDataPoint,
    ChartDatasets,
} from "@/features/dashboard/types";

export function buildChartDatasets(
    appts: Array<{ startTime: Date; status: string; amountPaid?: number | null }>,
    payments: Array<{ date: Date; amount: number; type?: string }>,
    includeRevenue: boolean
): ChartDatasets {
    const signedAmount = (p: { amount: number; type?: string }) =>
        p.type === "REFUND" ? -p.amount : p.amount;

    const weekly: ChartDataPoint[] = [];
    for (let i = -6; i <= 0; i++) {
        const b = getKarachiDayBounds(i);
        const dayAppts = appts.filter((a) => getKarachiDateKey(a.startTime) === b.dateKey);
        const rev = includeRevenue
            ? payments
                  .filter((p) => getKarachiDateKey(p.date) === b.dateKey)
                  .reduce((s, p) => s + signedAmount(p), 0)
            : null;
        weekly.push({ label: formatKarachiDate(b.startUtc, "short"), revenue: rev, appointments: dayAppts.length });
    }

    const monthly: ChartDataPoint[] = [];
    for (let m = -5; m <= 0; m++) {
        const mb = getKarachiMonthBounds(m);
        const mAppts = appts.filter((a) => a.startTime >= mb.startUtc && a.startTime <= mb.endUtc);
        const rev = includeRevenue
            ? payments
                  .filter((p) => p.date >= mb.startUtc && p.date <= mb.endUtc)
                  .reduce((s, p) => s + signedAmount(p), 0)
            : null;
        monthly.push({ label: formatKarachiDate(mb.startUtc, "month-year"), revenue: rev, appointments: mAppts.length });
    }

    const currYear = getKarachiMonthBounds(0).year;
    const yearly: ChartDataPoint[] = [currYear - 1, currYear].map((yr) => {
        const yAppts = appts.filter((a) => Number(getKarachiDateKey(a.startTime).slice(0, 4)) === yr);
        const rev = includeRevenue
            ? payments
                  .filter((p) => Number(getKarachiDateKey(p.date).slice(0, 4)) === yr)
                  .reduce((s, p) => s + signedAmount(p), 0)
            : null;
        return { label: String(yr), revenue: rev, appointments: yAppts.length };
    });

    return { weekly, monthly, yearly };
}

export function computeOutstanding(
    plans: Array<{
        totalCost: number;
        payments: Array<{ amount: number; type?: string }>;
    }>,
    appts: Array<{
        price: number;
        discount: number;
        amountPaid: number | null;
    }>,
    invoices: Array<{ dueAmount: number }> = []
): number {
    let total = invoices.reduce((sum, inv) => sum + Math.max(0, inv.dueAmount), 0);

    for (const pt of plans) {
        const paid = Math.max(
            0,
            pt.payments.reduce((s, p) => s + (p.type === "REFUND" ? -p.amount : p.amount), 0)
        );
        const due = Math.max(0, pt.totalCost - paid);
        if (due > 0) total += due;
    }

    for (const apt of appts) {
        const net = Math.max(0, (apt.price || 0) - (apt.discount || 0));
        const due = Math.max(0, net - (apt.amountPaid || 0));
        if (due > 0) total += due;
    }

    return total;
}
