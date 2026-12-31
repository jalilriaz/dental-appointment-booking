import prisma from "@/lib/prisma";

export type CaseOutcome = "ONGOING" | "COMPLETED";

const INACTIVE_VISIT_STATUSES = ["CANCELLED", "Not_Visited"] as const;

/**
 * Applies clinical case continuation ("ONGOING" vs "COMPLETED") for an appointment.
 * - "ONGOING": Ensures an IN_PROGRESS PatientTreatment episode exists and links this visit as Visit #N.
 * - "COMPLETED": Marks any linked PatientTreatment episode as COMPLETED (while preserving standalone 1-visit encounters cleanly).
 */
export async function applyAppointmentCaseOutcome(
    appointmentId: string,
    caseOutcome: CaseOutcome,
    actorUserId?: string
): Promise<{ patientTreatmentId: string | null; clinicalStatus: "IN_PROGRESS" | "COMPLETED" }> {
    return prisma.$transaction(async (tx) => {
        const appt = await tx.appointment.findUnique({
            where: { id: appointmentId },
            include: {
                treatment: { select: { id: true, price: true, isMultiSession: true } },
                payments: { select: { id: true } },
                patientTreatment: true,
            },
        });

        if (!appt) {
            throw new Error("Appointment not found");
        }

        if (caseOutcome === "ONGOING") {
            let plan = appt.patientTreatment;

            if (!plan) {
                plan = await tx.patientTreatment.findFirst({
                    where: {
                        patientId: appt.patientId,
                        treatmentId: appt.treatmentId,
                        clinicalStatus: "IN_PROGRESS",
                    },
                    orderBy: { startDate: "desc" },
                });
            }

            if (plan) {
                const existingActiveAppts = await tx.appointment.findMany({
                    where: {
                        patientTreatmentId: plan.id,
                        status: { notIn: [...INACTIVE_VISIT_STATUSES] },
                    },
                    orderBy: { startTime: "asc" },
                    select: { id: true },
                });

                const alreadyInPlan = existingActiveAppts.some((a) => a.id === appt.id);
                const nextTotalSessions = alreadyInPlan
                    ? Math.max(1, existingActiveAppts.length)
                    : existingActiveAppts.length + 1;
                const visitNumber = alreadyInPlan
                    ? appt.sessionNumber ||
                      existingActiveAppts.findIndex((a) => a.id === appt.id) + 1
                    : nextTotalSessions;

                if (plan.clinicalStatus !== "IN_PROGRESS" || plan.totalSessions < nextTotalSessions) {
                    const prevClinical = plan.clinicalStatus;
                    await tx.patientTreatment.update({
                        where: { id: plan.id },
                        data: {
                            clinicalStatus: "IN_PROGRESS",
                            totalSessions: Math.max(plan.totalSessions, nextTotalSessions),
                            status: plan.financialStatus === "FULLY_PAID" ? "FULLY_PAID" : "ONGOING",
                        },
                    });
                    if (prevClinical !== "IN_PROGRESS") {
                        await tx.planChangeLog.create({
                            data: {
                                patientTreatmentId: plan.id,
                                changedByUserId: actorUserId || null,
                                field: "clinicalStatus",
                                oldValue: prevClinical,
                                newValue: "IN_PROGRESS",
                            },
                        });
                    }
                }

                const normalizedLabel =
                    !appt.sessionLabel || appt.sessionLabel === "Single Visit"
                        ? `Visit #${visitNumber}`
                        : appt.sessionLabel;
                const keepPrice = appt.payments.length > 0 || (appt.amountPaid || 0) > 0;

                await tx.appointment.update({
                    where: { id: appt.id },
                    data: {
                        patientTreatmentId: plan.id,
                        sessionNumber: visitNumber,
                        sessionLabel: normalizedLabel,
                        ...(alreadyInPlan ? {} : { price: keepPrice ? appt.price : 0 }),
                    },
                });

                return { patientTreatmentId: plan.id, clinicalStatus: "IN_PROGRESS" };
            }

            // Create new IN_PROGRESS episode starting at Visit #1
            const baseCost = Math.max(0, (appt.price > 0 ? appt.price : appt.treatment.price) - (appt.discount || 0));
            const paidSoFar = appt.amountPaid || 0;
            const isFullyPaid = paidSoFar >= baseCost && baseCost > 0;
            const financialStatus = isFullyPaid
                ? "FULLY_PAID"
                : paidSoFar > 0
                  ? "PARTIALLY_PAID"
                  : "UNPAID";

            const createdPlan = await tx.patientTreatment.create({
                data: {
                    patientId: appt.patientId,
                    treatmentId: appt.treatmentId,
                    totalCost: baseCost,
                    totalSessions: 1,
                    clinicalStatus: "IN_PROGRESS",
                    financialStatus,
                    status: isFullyPaid ? "FULLY_PAID" : "ONGOING",
                    startDate: appt.startTime,
                },
            });

            const keepPrice = appt.payments.length > 0 || paidSoFar > 0;
            await tx.appointment.update({
                where: { id: appt.id },
                data: {
                    patientTreatmentId: createdPlan.id,
                    sessionNumber: 1,
                    sessionLabel: "Visit #1",
                    price: keepPrice ? appt.price : 0,
                },
            });

            return { patientTreatmentId: createdPlan.id, clinicalStatus: "IN_PROGRESS" };
        }

        // caseOutcome === "COMPLETED"
        if (appt.patientTreatment) {
            const prevClinical = appt.patientTreatment.clinicalStatus;
            if (prevClinical !== "COMPLETED") {
                await tx.patientTreatment.update({
                    where: { id: appt.patientTreatment.id },
                    data: {
                        clinicalStatus: "COMPLETED",
                        status:
                            appt.patientTreatment.financialStatus === "FULLY_PAID"
                                ? "FULLY_PAID"
                                : "COMPLETED",
                    },
                });
                await tx.planChangeLog.create({
                    data: {
                        patientTreatmentId: appt.patientTreatment.id,
                        changedByUserId: actorUserId || null,
                        field: "clinicalStatus",
                        oldValue: prevClinical,
                        newValue: "COMPLETED",
                    },
                });
            }
            return { patientTreatmentId: appt.patientTreatment.id, clinicalStatus: "COMPLETED" };
        }

        return { patientTreatmentId: null, clinicalStatus: "COMPLETED" };
    });
}
