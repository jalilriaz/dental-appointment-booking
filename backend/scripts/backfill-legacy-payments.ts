import prisma from "../src/lib/prisma";

async function main() {
    console.log("Auditing un-ledgered completed appointments & linked follow-up prices...");

    const unledgeredCompleted = await prisma.appointment.findMany({
        where: {
            status: "COMPLETED",
            amountPaid: { gt: 0 },
            payments: { none: {} },
        },
        include: {
            treatment: true,
        },
        orderBy: { startTime: "asc" },
    });

    let backfilledPayments = 0;
    let createdPlans = 0;

    for (const appt of unledgeredCompleted) {
        const paidAmount = appt.amountPaid || 0;
        if (paidAmount <= 0) continue;

        await prisma.$transaction(async (tx) => {
            let ptId = appt.patientTreatmentId;

            if (!ptId) {
                const netCost = Math.max(0, (appt.price || appt.treatment.price) - (appt.discount || 0));
                const isFullyPaid = paidAmount >= netCost && netCost > 0;
                const pt = await tx.patientTreatment.create({
                    data: {
                        patientId: appt.patientId,
                        treatmentId: appt.treatmentId,
                        totalCost: netCost,
                        totalSessions: 1,
                        clinicalStatus: "COMPLETED",
                        financialStatus: isFullyPaid ? "FULLY_PAID" : "PARTIALLY_PAID",
                        status: isFullyPaid ? "FULLY_PAID" : "COMPLETED",
                        startDate: appt.startTime,
                    },
                });
                ptId = pt.id;
                createdPlans += 1;

                await tx.appointment.update({
                    where: { id: appt.id },
                    data: {
                        patientTreatmentId: ptId,
                        sessionNumber: appt.sessionNumber ?? 1,
                        sessionLabel: appt.sessionLabel || "Single Visit",
                    },
                });
            }

            await tx.payment.create({
                data: {
                    amount: paidAmount,
                    type: "PAYMENT",
                    method: "CASH",
                    date: appt.checkoutTime ?? appt.startTime,
                    notes: "Backfilled legacy completed visit payment",
                    appointmentId: appt.id,
                    patientTreatmentId: ptId,
                },
            });
            backfilledPayments += 1;
        });
    }

    const normalizedFollowUps = await prisma.appointment.updateMany({
        where: {
            patientTreatmentId: { not: null },
            sessionNumber: { gt: 1 },
            price: { gt: 0 },
        },
        data: {
            price: 0,
        },
    });

    console.log(
        JSON.stringify(
            {
                unledgeredFound: unledgeredCompleted.length,
                createdPlans,
                backfilledPayments,
                normalizedFollowUpPrices: normalizedFollowUps.count,
            },
            null,
            2
        )
    );
}

main()
    .catch((err) => {
        console.error("Backfill failed:", err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
