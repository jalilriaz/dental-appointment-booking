import type { Prisma } from "@/src/generated/client";

type PlanForReuse = {
    clinicalStatus: string;
    totalCost: number;
    totalSessions: number;
    treatment: { isMultiSession: boolean };
    payments: { amount: number; type: string }[];
    appointments: unknown[];
};

/**
 * A new visit joins an open case. A long case that was closed with money still owed
 * stays the place for later visits, so the treatment is not charged a second time.
 * A one-visit treatment is not long, so a repeat of it is charged as new.
 */
export function takesFurtherVisits(plan: PlanForReuse): boolean {
    if (plan.clinicalStatus === "IN_PROGRESS") return true;
    if (plan.clinicalStatus !== "COMPLETED") return false;
    const isLong = plan.treatment.isMultiSession || plan.totalSessions > 1 || plan.appointments.length > 1;
    const paid = plan.payments.reduce((sum, p) => sum + (p.type === "REFUND" ? -p.amount : p.amount), 0);
    return isLong && paid < plan.totalCost;
}

/** The plan a visit for this treatment belongs on: the open case first, then one still owing. */
export async function findOpenPlan(db: Pick<Prisma.TransactionClient, "patientTreatment">, patientId: string, treatmentId: string) {
    const plans = await db.patientTreatment.findMany({
        where: { patientId, treatmentId },
        include: {
            treatment: { select: { isMultiSession: true } },
            payments: { select: { amount: true, type: true } },
            appointments: { where: { status: { notIn: ["CANCELLED", "Not_Visited"] } }, select: { id: true } },
        },
        orderBy: { startDate: "desc" },
    });
    const plan = plans.find((p) => p.clinicalStatus === "IN_PROGRESS") ?? plans.find(takesFurtherVisits);
    if (!plan) return null;
    // Callers get the plan's own fields, without what was loaded to choose it
    const { treatment: _treatment, payments: _payments, appointments: _appointments, ...fields } = plan;
    return fields;
}
