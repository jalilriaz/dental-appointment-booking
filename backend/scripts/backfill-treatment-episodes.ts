import prisma from "../src/lib/prisma";

const MULTI_VISIT_TREATMENT_NAMES = [
  "German Implant Kit",
  "American Implant Kit",
  "Korean Implant Kit",
  "Multi Canal RCT",
  "Metal Braces",
  "Ceramic Braces",
  "Invisible Aligners",
];

const INACTIVE_VISIT_STATUSES = new Set(["CANCELLED", "Not_Visited"]);

async function main() {
  console.log("🔄 Starting T1: Treatment Catalog Sync & Episode Backfill...");

  await prisma.$transaction(async (tx) => {
    // 1. Sync multi-visit hints without setting any rigid defaultSessions cap (keep defaultSessions = 1)
    const enableResult = await tx.treatment.updateMany({
      where: { name: { in: MULTI_VISIT_TREATMENT_NAMES } },
      data: {
        isMultiSession: true,
        defaultSessions: 1,
      },
    });
    const disableResult = await tx.treatment.updateMany({
      where: { name: { notIn: MULTI_VISIT_TREATMENT_NAMES } },
      data: {
        defaultSessions: 1,
      },
    });
    console.log(
      `✅ Synced Treatment catalog hints: ${enableResult.count} multi-visit enabled, ${disableResult.count} single-visit default normalized (no fixed session caps).`
    );

    // 2. Find all multi-visit treatments in DB
    const multiTreatments = await tx.treatment.findMany({
      where: { isMultiSession: true },
      select: { id: true, name: true, price: true },
    });
    const multiMap = new Map(multiTreatments.map((t) => [t.id, t]));

    // 3. Inspect all appointments for multi-visit treatments grouped by (patientId, treatmentId)
    const multiAppts = await tx.appointment.findMany({
      where: { treatmentId: { in: Array.from(multiMap.keys()) } },
      orderBy: { startTime: "asc" },
      include: {
        payments: true,
        patient: { select: { name: true, patientCode: true } },
      },
    });

    const groups = new Map<string, typeof multiAppts>();
    for (const apt of multiAppts) {
      const key = `${apt.patientId}::${apt.treatmentId}`;
      const list = groups.get(key) || [];
      list.push(apt);
      groups.set(key, list);
    }

    for (const [key, appts] of groups.entries()) {
      const [patientId, treatmentId] = key.split("::");
      const treatment = multiMap.get(treatmentId)!;
      const activeVisits = appts.filter((a) => !INACTIVE_VISIT_STATUSES.has(a.status));

      // Skip if patient only ever had missed/cancelled attempts and zero active/scheduled/completed visits
      if (activeVisits.length === 0) {
        continue;
      }

      // Only consolidate into an ongoing episode if there are multiple appointments OR an existing PatientTreatment
      const existingPlan = await tx.patientTreatment.findFirst({
        where: { patientId, treatmentId },
        orderBy: { startDate: "asc" },
        include: { payments: true },
      });

      if (appts.length < 2 && !existingPlan) {
        continue;
      }

      const hasUpcomingOrInProgressVisit = activeVisits.some((a) =>
        ["SCHEDULED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(a.status)
      );
      const shouldBeOngoing = hasUpcomingOrInProgressVisit || activeVisits.length > 1;

      let targetPlanId: string;

      if (existingPlan) {
        const netPaid = Math.max(
          0,
          existingPlan.payments.reduce(
            (sum, p) => sum + (p.type === "REFUND" ? -p.amount : p.amount),
            0
          )
        );
        const isFullyPaid = netPaid >= existingPlan.totalCost && existingPlan.totalCost > 0;
        const financialStatus = isFullyPaid
          ? "FULLY_PAID"
          : netPaid > 0
            ? "PARTIALLY_PAID"
            : "UNPAID";

        const updatedPlan = await tx.patientTreatment.update({
          where: { id: existingPlan.id },
          data: {
            totalSessions: Math.max(1, activeVisits.length),
            clinicalStatus: shouldBeOngoing ? "IN_PROGRESS" : existingPlan.clinicalStatus,
            financialStatus,
            status: shouldBeOngoing ? (isFullyPaid ? "FULLY_PAID" : "ONGOING") : existingPlan.status,
          },
        });
        targetPlanId = updatedPlan.id;
      } else {
        const createdPlan = await tx.patientTreatment.create({
          data: {
            patientId,
            treatmentId,
            totalCost: treatment.price,
            totalSessions: Math.max(1, activeVisits.length),
            clinicalStatus: "IN_PROGRESS",
            financialStatus: "UNPAID",
            status: "ONGOING",
            startDate: appts[0].startTime,
          },
        });
        targetPlanId = createdPlan.id;
      }

      // Link every appointment in this episode in chronological order
      let visitCounter = 0;
      for (const apt of appts) {
        const isInactive = INACTIVE_VISIT_STATUSES.has(apt.status);
        if (!isInactive) {
          visitCounter += 1;
        }

        const nextSessionNumber = isInactive ? null : visitCounter;
        const nextSessionLabel = isInactive
          ? apt.status === "Not_Visited"
            ? "Missed Visit"
            : "Cancelled Visit"
          : `Visit #${visitCounter}`;

        // Keep price on appointment 0 once linked to PatientTreatment so PatientTreatment.totalCost is billed once
        const hasLinkedPaymentOnApt = apt.payments.length > 0;
        const nextAptPrice = hasLinkedPaymentOnApt ? apt.price : 0;

        await tx.appointment.update({
          where: { id: apt.id },
          data: {
            patientTreatmentId: targetPlanId,
            sessionNumber: nextSessionNumber,
            sessionLabel: nextSessionLabel,
            price: nextAptPrice,
          },
        });
      }

      console.log(
        `✅ Consolidated ${appts.length} appointment(s) (${activeVisits.length} active) for patient "${appts[0].patient.name}" (#${appts[0].patient.patientCode}) → ${treatment.name} [Plan ${targetPlanId}, clinicalStatus=IN_PROGRESS]`
      );
    }
  });

  console.log("🎉 T1 Backfill completed successfully.");
}

main()
  .catch((err) => {
    console.error("❌ T1 Backfill failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
