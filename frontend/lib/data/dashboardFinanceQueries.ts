import prisma from "@/lib/prisma";

export async function fetchAdminFinanceData(
    currMonth: { startUtc: Date; endUtc: Date },
    prevMonth: { startUtc: Date; endUtc: Date },
    yearStart: Date
) {
    const [
        currPaymentsAgg,
        currRefundsAgg,
        prevPaymentsAgg,
        prevRefundsAgg,
        yearPayments,
        unpaidPlans,
        unpaidAppts,
    ] = await Promise.all([
        prisma.payment.aggregate({
            where: {
                type: "PAYMENT",
                date: { gte: currMonth.startUtc, lte: currMonth.endUtc },
            },
            _sum: { amount: true },
        }),
        prisma.payment.aggregate({
            where: {
                type: "REFUND",
                date: { gte: currMonth.startUtc, lte: currMonth.endUtc },
            },
            _sum: { amount: true },
        }),
        prisma.payment.aggregate({
            where: {
                type: "PAYMENT",
                date: { gte: prevMonth.startUtc, lte: prevMonth.endUtc },
            },
            _sum: { amount: true },
        }),
        prisma.payment.aggregate({
            where: {
                type: "REFUND",
                date: { gte: prevMonth.startUtc, lte: prevMonth.endUtc },
            },
            _sum: { amount: true },
        }),
        prisma.payment.findMany({
            where: { date: { gte: yearStart } },
            select: {
                date: true,
                amount: true,
                type: true,
                appointment: { select: { treatmentId: true } },
                patientTreatment: { select: { treatmentId: true } },
            },
        }),
        prisma.patientTreatment.findMany({
            where: { financialStatus: { in: ["UNPAID", "PARTIALLY_PAID"] } },
            select: {
                totalCost: true,
                payments: { select: { amount: true, type: true } },
            },
        }),
        prisma.appointment.findMany({
            where: { status: "COMPLETED", patientTreatmentId: null },
            select: {
                price: true,
                discount: true,
                amountPaid: true,
            },
            orderBy: { startTime: "desc" },
        }),
    ]);

    return {
        revenueThisMonth: (currPaymentsAgg._sum.amount || 0) - (currRefundsAgg._sum.amount || 0),
        revenueLastMonth: (prevPaymentsAgg._sum.amount || 0) - (prevRefundsAgg._sum.amount || 0),
        yearPayments,
        unpaidPlans,
        unpaidAppts,
    };
}
