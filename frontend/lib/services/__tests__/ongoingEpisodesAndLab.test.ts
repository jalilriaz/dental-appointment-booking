import test from "node:test";
import assert from "node:assert/strict";
import prisma from "../../prisma";
import { applyAppointmentCaseOutcome } from "../treatmentEpisodes";
import { createLabOrder, updateLabOrder } from "../labOrders";
import { loadLabOrdersBundle } from "../../data/polishData";
import { loadPatientProfileBundle } from "../../data/patientClinicalData";
import { getDashboardData } from "../../data/dashboard";
import { getAgingReport, getProfitReport } from "../../data/financeReports";
import { getKarachiDateKey, getKarachiMonthBounds } from "../../format";
import { doctorCanAccessPatient } from "../../auth/doctorScope";

test("Ongoing Treatment Episode: promotes 1-visit encounter to ONGOING, completes case, and reopens cleanly", async () => {
    const doctor = await prisma.doctor.findFirstOrThrow({ where: { isActive: true } });
    const scaling = await prisma.treatment.findFirstOrThrow({ where: { name: "Basic Scaling" } });

    const tempPatient = await prisma.user.create({
        data: {
            name: "Episode Unit Test Patient",
            phone: `+92399${Math.floor(1000000 + Math.random() * 8999999)}`,
            role: "PATIENT",
            primaryDoctorId: doctor.id,
        },
    });

    let createdPlanId: string | null = null;
    let appt1Id: string | null = null;

    try {
        // Arrange: Create an initial unlinked appointment
        const start = new Date("2026-12-24T09:00:00.000Z");
        const end = new Date("2026-12-24T09:10:00.000Z");
        const appt1 = await prisma.appointment.create({
            data: {
                patientId: tempPatient.id,
                treatmentId: scaling.id,
                doctorId: doctor.id,
                startTime: start,
                endTime: end,
                status: "COMPLETED",
                price: scaling.price,
            },
        });
        appt1Id = appt1.id;

        // Act 1: Doctor marks caseOutcome = "ONGOING" (even on a normally 1-visit Scaling)
        const ongoingRes = await applyAppointmentCaseOutcome(appt1.id, "ONGOING");
        createdPlanId = ongoingRes.patientTreatmentId;

        // Assert 1: PatientTreatment is IN_PROGRESS and appointment is Visit #1
        assert.ok(createdPlanId, "Expected an IN_PROGRESS PatientTreatment ID");
        assert.equal(ongoingRes.clinicalStatus, "IN_PROGRESS");

        const updatedAppt1 = await prisma.appointment.findUniqueOrThrow({ where: { id: appt1.id } });
        assert.equal(updatedAppt1.patientTreatmentId, createdPlanId);
        assert.equal(updatedAppt1.sessionNumber, 1);
        assert.equal(updatedAppt1.sessionLabel, "Visit #1");

        // Act 2: Doctor marks caseOutcome = "COMPLETED"
        const completedRes = await applyAppointmentCaseOutcome(appt1.id, "COMPLETED");
        assert.equal(completedRes.clinicalStatus, "COMPLETED");

        const closedPlan = await prisma.patientTreatment.findUniqueOrThrow({ where: { id: createdPlanId } });
        assert.equal(closedPlan.clinicalStatus, "COMPLETED");

        // Act 3 (Edge Case #1): Reopen completed case for follow-up adjustment
        const reopenedRes = await applyAppointmentCaseOutcome(appt1.id, "ONGOING");
        assert.equal(reopenedRes.clinicalStatus, "IN_PROGRESS");
        assert.equal(reopenedRes.patientTreatmentId, createdPlanId);
    } finally {
        if (appt1Id) {
            await prisma.appointment.deleteMany({ where: { id: appt1Id } });
        }
        if (createdPlanId) {
            await prisma.planChangeLog.deleteMany({ where: { patientTreatmentId: createdPlanId } });
            await prisma.patientTreatment.deleteMany({ where: { id: createdPlanId } });
        }
        await prisma.user.deleteMany({ where: { id: tempPatient.id } });
    }
});

test("Lab Orders Bundle: prioritizes lab-eligible active cases, scopes doctor patients, and exposes optional lab price to DOCTOR/STAFF/ADMIN", async () => {
    const ayesha = await prisma.doctor.findFirstOrThrow({ where: { name: { contains: "Ayesha" } } });
    const john = await prisma.doctor.findFirstOrThrow({ where: { name: { contains: "John" } } });

    const doctorBundle = await loadLabOrdersBundle("DOCTOR", ayesha.id);
    assert.ok(doctorBundle.patients.length >= 5, "Doctor should see all of their patients, not just 1");
    assert.equal(doctorBundle.patients[0].isLabEligible, true, "Lab-eligible patients must be sorted first");

    const staffBundle = await loadLabOrdersBundle("STAFF");
    const adminBundle = await loadLabOrdersBundle("ADMIN");
    assert.equal(staffBundle.orders.length, adminBundle.orders.length);

    const pricedAdminOrder = adminBundle.orders.find((o) => o.cost > 0);
    if (pricedAdminOrder) {
        const matchingStaffOrder = staffBundle.orders.find((o) => o.id === pricedAdminOrder.id);
        assert.equal(
            matchingStaffOrder?.cost,
            pricedAdminOrder.cost,
            "STAFF role should see optional lab order price for dispatch/receive workflows"
        );
    }

    const johnBundle = await loadLabOrdersBundle("DOCTOR", john.id);
    for (const order of johnBundle.orders) {
        const canAccess = await doctorCanAccessPatient(john.id, order.patientId);
        assert.ok(
            order.doctorId === john.id || canAccess,
            "DOCTOR role must remain strictly isolated to their own patients' lab orders"
        );
    }
});

test("Single-Ledger Financial Reconciliation & Optional Lab Cost Lifecycle: Dashboard, Profit, Aging, and Lab Deductions match to the exact rupee", async () => {
    const currMonth = getKarachiMonthBounds(0);
    const startKey = getKarachiDateKey(currMonth.startUtc);
    const endKey = getKarachiDateKey(currMonth.endUtc);

    const [dashboard, profitBefore, aging] = await Promise.all([
        getDashboardData("ADMIN"),
        getProfitReport(startKey, endKey),
        getAgingReport(),
    ]);

    assert.equal(
        dashboard.kpis.revenueThisMonth,
        profitBefore.netRevenue,
        "Admin Dashboard monthly revenue must equal /admin/revenue net patient revenue to the exact rupee"
    );
    assert.equal(
        dashboard.kpis.outstandingBalance,
        aging.summary.total,
        "Admin Dashboard outstanding balance must equal /admin/revenue Aging report total to the exact rupee"
    );
    assert.equal(
        profitBefore.profit,
        profitBefore.netRevenue - profitBefore.labCostsTotal - profitBefore.expensesTotal,
        "Profit must equal Net Revenue minus Dental Lab Costs minus Operating Expenses"
    );

    // Test optional pricing lifecycle: REQUESTED (Rs 0) -> SENT (Rs 0) -> RECEIVED (Rs 12,000) -> IN_PROGRESS remake (still Rs 12,000 once) -> CANCELLED (Rs 0)
    const adminUser = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    const doctor = await prisma.doctor.findFirstOrThrow({ where: { isActive: true } });
    const patient = await prisma.user.findFirstOrThrow({ where: { role: "PATIENT", deletedAt: null } });

    let tempLabId: string | null = null;
    try {
        // 1. Doctor requests lab work without price (cost = 0)
        const requested = await createLabOrder(
            {
                patientId: patient.id,
                doctorId: doctor.id,
                labName: "To be assigned by desk",
                workType: "Zirconia Crown",
                toothNumbers: "#16",
                shade: "A2",
                cost: 0,
                status: "REQUESTED",
            },
            adminUser.id
        );
        tempLabId = requested.id;

        const afterRequest = await getProfitReport(startKey, endKey);
        assert.equal(afterRequest.labCostsTotal, profitBefore.labCostsTotal, "Unpriced REQUESTED order must not change lab deductions");

        // 2. Reception dispatches without price yet (cost = 0, optional!)
        await updateLabOrder(tempLabId, { status: "SENT", labName: "Test Ceramics Lab" }, adminUser.id);
        const afterUnpricedDispatch = await getProfitReport(startKey, endKey);
        assert.equal(afterUnpricedDispatch.labCostsTotal, profitBefore.labCostsTotal, "Optional Rs. 0 SENT order must not change lab deductions");

        // 3. Reception/Doctor adds price Rs. 12,000 when receiving the order
        await updateLabOrder(tempLabId, { status: "RECEIVED", cost: 12000 }, adminUser.id);
        const afterPricedReceive = await getProfitReport(startKey, endKey);
        assert.equal(afterPricedReceive.labCostsTotal, profitBefore.labCostsTotal + 12000);
        assert.equal(afterPricedReceive.profit, profitBefore.profit - 12000);
        const ledgerRow = afterPricedReceive.labOrders.find((o) => o.id === tempLabId);
        assert.ok(ledgerRow, "Priced received lab order must appear in itemized labOrders deduction ledger");
        assert.equal(ledgerRow.workType, "Zirconia Crown");
        assert.equal(ledgerRow.toothNumbers, "#16");
        assert.equal(ledgerRow.shade, "A2");
        assert.equal(ledgerRow.labName, "Test Ceramics Lab");

        // 4. Doctor returns for Adjustment / Remake (IN_PROGRESS) -> stays deducted once without flickering or doubling
        await updateLabOrder(tempLabId, { status: "IN_PROGRESS", notes: "Adjustment: occlusal high spot" }, adminUser.id);
        const afterRemake = await getProfitReport(startKey, endKey);
        assert.equal(afterRemake.labCostsTotal, profitBefore.labCostsTotal + 12000);

        // 5. Cancelled order is excluded from revenue deductions
        await updateLabOrder(tempLabId, { status: "CANCELLED" }, adminUser.id);
        const afterCancel = await getProfitReport(startKey, endKey);
        assert.equal(afterCancel.labCostsTotal, profitBefore.labCostsTotal);
    } finally {
        if (tempLabId) {
            await prisma.auditLog.deleteMany({ where: { entity: "LabOrder", entityId: tempLabId } });
            await prisma.labOrder.deleteMany({ where: { id: tempLabId } });
        }
    }
});

test("Unified Patient Profile & Cross-Doctor RBAC Isolation: groups Mujtaba implant visits and enforces 403 boundary", async () => {
    const mujtabaId = "16117488-e75c-416c-86a4-559266c5e9f2";
    const ayesha = await prisma.doctor.findFirstOrThrow({ where: { name: { contains: "Ayesha" } } });
    const john = await prisma.doctor.findFirstOrThrow({ where: { name: { contains: "John" } } });

    const ayeshaCanView = await doctorCanAccessPatient(ayesha.id, mujtabaId);
    const johnCanView = await doctorCanAccessPatient(john.id, mujtabaId);
    assert.equal(ayeshaCanView, true);
    assert.equal(johnCanView, false);

    const bundle = await loadPatientProfileBundle(mujtabaId, "ADMIN");
    assert.ok(bundle, "Expected Mujtaba profile bundle");

    const implantPlans = bundle.patient.patientTreatments.filter(
        (pt) => pt.treatment.name === "American Implant Kit"
    );
    assert.equal(implantPlans.length, 1, "All 3 American Implant visits must belong to 1 unified case");
    assert.equal(implantPlans[0].clinicalStatus, "IN_PROGRESS");
    assert.equal(implantPlans[0].totalCost, 90000);

    const linkedVisits = bundle.patient.appointments.filter(
        (a) => a.patientTreatmentId === implantPlans[0].id
    );
    assert.ok(linkedVisits.length >= 3, "Expected at least 3 linked visits in Mujtaba ongoing implant case");
    assert.ok(
        linkedVisits.every((v) => v.sessionLabel !== "Single Visit"),
        "No ongoing implant visit should carry the 'Single Visit' label"
    );
});
