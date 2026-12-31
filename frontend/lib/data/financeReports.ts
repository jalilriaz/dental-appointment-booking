import prisma from "@/lib/prisma";
import { getKarachiDateKey } from "@/lib/format";
import { getKarachiBoundsForDateKey, shiftDateKey } from "@/lib/karachi-date";
import { ALL_PAYMENT_METHODS } from "@/lib/constants/payment-methods";
import { calculateCashBasisProfit, splitByWeight } from "@/lib/services/moneyMath";
import { buildPaginatedResult, normalizePageParams, paginateArray } from "@/lib/data/pagination";

export { getAgingReport } from "@/lib/data/agingReport";

export interface DoctorPatientDetail {
    patientId: string;
    patientName: string;
    patientCode: number | null;
    visitsCount: number;
    totalPaid: number;
    lastVisitDate: string;
    procedures: string[];
}

export interface DailyCashflowPoint {
    dateKey: string;
    label: string;
    payments: number;
    refunds: number;
    labCosts: number;
    expenses: number;
    netProfit: number;
}

export interface TreatmentRevenueRow {
    treatmentName: string;
    revenue: number;
    patientsCount: number;
    paymentsCount: number;
    sharePercent: number;
}

function formatShortDayLabel(dateKey: string): string {
    const [, m, d] = dateKey.split("-");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const monthLabel = months[Math.max(0, Number(m) - 1)] ?? m;
    return `${Number(d)} ${monthLabel}`;
}

function buildDoctorFilterForPayment(doctorId?: string) {
    if (!doctorId) return undefined;
    return {
        OR: [
            { appointment: { doctorId } },
            { appointment: { doctorId: null, checkedOutByDoctorId: doctorId } },
            { appointmentId: null, patientTreatment: { patient: { primaryDoctorId: doctorId } } },
            { invoice: { items: { some: { performedByDoctorId: doctorId } } } },
        ],
    };
}

function paymentDoctorNames(
    items: { performedByDoctor: { name: string } | null }[] | undefined,
    fallback: string | null
) {
    const names = new Set((items ?? []).map((i) => i.performedByDoctor?.name ?? fallback).filter(Boolean));
    return names.size ? Array.from(names).join(", ") : fallback;
}

function buildDoctorFilterForLabOrder(doctorId?: string) {
    if (!doctorId) return undefined;
    return {
        OR: [
            { doctorId },
            { doctorId: null, appointment: { doctorId } },
            { doctorId: null, appointmentId: null, patient: { primaryDoctorId: doctorId } },
        ],
    };
}

export async function getProfitReport(startDateKey: string, endDateKey: string, doctorId?: string) {
    const startUtc = getKarachiBoundsForDateKey(startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(endDateKey).endUtc;
    const cleanDoctorId = doctorId && doctorId !== "all" ? doctorId : undefined;

    const [payments, expenses, labOrdersRaw, activeDoctors, appointmentsInPeriod] = await Promise.all([
        prisma.payment.findMany({
            where: {
                date: { gte: startUtc, lte: endUtc },
                ...(buildDoctorFilterForPayment(cleanDoctorId) ?? {}),
            },
            include: {
                appointment: {
                    select: {
                        doctor: { select: { id: true, name: true, specialty: true } },
                        checkedOutByDoctor: { select: { id: true, name: true, specialty: true } },
                    },
                },
                invoice: {
                    select: {
                        items: {
                            select: {
                                amount: true,
                                description: true,
                                treatment: { select: { name: true } },
                                performedByDoctor: { select: { id: true, name: true, specialty: true } },
                            },
                        },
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
                                patientCode: true,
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
        cleanDoctorId
            ? Promise.resolve([])
            : prisma.expense.findMany({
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
                ...(cleanDoctorId ? { AND: [buildDoctorFilterForLabOrder(cleanDoctorId)!] } : {}),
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
                        checkedOutByDoctor: { select: { id: true, name: true, specialty: true } },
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
        prisma.appointment.findMany({
            where: {
                startTime: { gte: startUtc, lte: endUtc },
                ...(cleanDoctorId
                    ? {
                          OR: [
                              { doctorId: cleanDoctorId },
                              { doctorId: null, checkedOutByDoctorId: cleanDoctorId },
                          ],
                      }
                    : {}),
            },
            select: {
                id: true,
                doctorId: true,
                checkedOutByDoctorId: true,
                patientId: true,
                status: true,
                startTime: true,
                doctor: { select: { id: true, name: true, specialty: true } },
                checkedOutByDoctor: { select: { id: true, name: true, specialty: true } },
                patient: { select: { id: true, name: true, patientCode: true } },
                treatment: { select: { name: true } },
            },
        }),
    ]);

    // Determine which patients in this period visited BEFORE startUtc (for New vs Returning split)
    const periodPatientIds = Array.from(
        new Set([
            ...appointmentsInPeriod.map((a) => a.patientId),
            ...payments.map((p) => p.patientTreatment.patient.id),
        ])
    );
    const priorVisits = periodPatientIds.length
        ? await prisma.appointment.findMany({
              where: {
                  patientId: { in: periodPatientIds },
                  status: "COMPLETED",
                  startTime: { lt: startUtc },
              },
              select: { patientId: true },
              distinct: ["patientId"],
          })
        : [];
    const returningPatientSet = new Set(priorVisits.map((v) => v.patientId));

    const labOrdersSorted = [...labOrdersRaw].sort((a, b) => {
        const aTime = (a.receivedDate ?? a.sentDate).getTime();
        const bTime = (b.receivedDate ?? b.sentDate).getTime();
        return bTime - aTime;
    });

    // Daily cashflow series
    const dailyMap = new Map<string, DailyCashflowPoint>();
    let cursorKey = startDateKey;
    let guard = 0;
    while (cursorKey <= endDateKey && guard < 400) {
        dailyMap.set(cursorKey, {
            dateKey: cursorKey,
            label: formatShortDayLabel(cursorKey),
            payments: 0,
            refunds: 0,
            labCosts: 0,
            expenses: 0,
            netProfit: 0,
        });
        cursorKey = shiftDateKey(cursorKey, 1);
        guard += 1;
    }

    let paymentsTotal = 0;
    let refundsTotal = 0;
    const byMethod = new Map<string, { payments: number; refunds: number }>();
    for (const m of ALL_PAYMENT_METHODS) byMethod.set(m.value, { payments: 0, refunds: 0 });

    interface DoctorAccumulator {
        doctorId: string | null;
        doctorName: string;
        specialty: string;
        totalAppointments: number;
        completedVisits: number;
        cancelledOrMissed: number;
        payments: number;
        refunds: number;
        labCosts: number;
        patientIds: Set<string>;
        procedureCounts: Map<string, number>;
        patientsMap: Map<string, DoctorPatientDetail & { procedureSet: Set<string> }>;
    }

    const byDoctor = new Map<string, DoctorAccumulator>();
    const ensureDoctor = (doc: { id: string | null; name: string; specialty: string }): DoctorAccumulator => {
        const key = doc.id ?? "__unassigned__";
        const existing = byDoctor.get(key);
        if (existing) return existing;
        const created: DoctorAccumulator = {
            doctorId: doc.id,
            doctorName: doc.name,
            specialty: doc.specialty,
            totalAppointments: 0,
            completedVisits: 0,
            cancelledOrMissed: 0,
            payments: 0,
            refunds: 0,
            labCosts: 0,
            patientIds: new Set(),
            procedureCounts: new Map(),
            patientsMap: new Map(),
        };
        byDoctor.set(key, created);
        return created;
    };

    for (const doc of activeDoctors) {
        if (!cleanDoctorId || doc.id === cleanDoctorId) {
            ensureDoctor({ id: doc.id, name: doc.name, specialty: doc.specialty });
        }
    }

    const ensureDoctorPatient = (
        docAcc: DoctorAccumulator,
        patient: { id: string; name: string; patientCode: number | null },
        visitIso: string
    ) => {
        const existing = docAcc.patientsMap.get(patient.id);
        if (existing) {
            if (visitIso > existing.lastVisitDate) existing.lastVisitDate = visitIso;
            return existing;
        }
        const created = {
            patientId: patient.id,
            patientName: patient.name,
            patientCode: patient.patientCode,
            visitsCount: 0,
            totalPaid: 0,
            lastVisitDate: visitIso,
            procedures: [] as string[],
            procedureSet: new Set<string>(),
        };
        docAcc.patientsMap.set(patient.id, created);
        return created;
    };

    for (const appt of appointmentsInPeriod) {
        const effectiveDoc = appt.doctor ?? appt.checkedOutByDoctor;
        const effectiveDocId = effectiveDoc?.id ?? appt.doctorId ?? appt.checkedOutByDoctorId ?? null;
        const docAcc = ensureDoctor({
            id: effectiveDocId,
            name: effectiveDoc?.name ?? (effectiveDocId ? "Inactive Doctor" : "Unassigned"),
            specialty: effectiveDoc?.specialty ?? "No doctor linked",
        });
        docAcc.totalAppointments += 1;
        if (appt.status === "COMPLETED") {
            docAcc.completedVisits += 1;
            docAcc.patientIds.add(appt.patientId);
            const procName = appt.treatment.name;
            docAcc.procedureCounts.set(procName, (docAcc.procedureCounts.get(procName) || 0) + 1);
            const ptDetail = ensureDoctorPatient(docAcc, appt.patient, appt.startTime.toISOString());
            ptDetail.visitsCount += 1;
            ptDetail.procedureSet.add(procName);
        } else if (appt.status === "CANCELLED" || appt.status === "Not_Visited") {
            docAcc.cancelledOrMissed += 1;
        }
    }

    const byTreatment = new Map<string, { revenue: number; patientIds: Set<string>; paymentsCount: number }>();

    for (const p of payments) {
        const fallbackDoc =
            p.appointment?.doctor ??
            p.appointment?.checkedOutByDoctor ??
            p.patientTreatment.patient.primaryDoctor ??
            null;
        const planProcedure = p.patientTreatment.treatment.name;
        // An invoice payment belongs to whoever performed each item, not to the plan that holds it
        const items = p.invoice?.items ?? [];
        const amounts = splitByWeight(p.amount, items.map((i) => i.amount));
        const shares = items.length
            ? items.map((i, idx) => ({
                  amount: amounts[idx],
                  doc: i.performedByDoctor ?? fallbackDoc,
                  procName: i.treatment?.name ?? i.description,
              }))
            : [{ amount: p.amount, doc: fallbackDoc, procName: planProcedure }];

        for (const { amount, doc, procName } of shares) {
            if (cleanDoctorId && doc?.id !== cleanDoctorId) continue;
            const cur = byMethod.get(p.method) || { payments: 0, refunds: 0 };
            const docAcc = ensureDoctor({
                id: doc?.id ?? null,
                name: doc?.name ?? "Unassigned",
                specialty: doc?.specialty ?? "No doctor linked",
            });

            const pt = p.patientTreatment.patient;
            const treatCur = byTreatment.get(procName) ?? { revenue: 0, patientIds: new Set(), paymentsCount: 0 };
            const ptDetail = ensureDoctorPatient(docAcc, pt, p.date.toISOString());
            ptDetail.procedureSet.add(procName);

            const dayKey = getKarachiDateKey(p.date);
            const dayPoint = dailyMap.get(dayKey);

            if (p.type === "REFUND") {
                refundsTotal += amount;
                cur.refunds += amount;
                docAcc.refunds += amount;
                treatCur.revenue -= amount;
                ptDetail.totalPaid -= amount;
                if (dayPoint) dayPoint.refunds += amount;
            } else {
                paymentsTotal += amount;
                cur.payments += amount;
                docAcc.payments += amount;
                docAcc.patientIds.add(pt.id);
                treatCur.revenue += amount;
                treatCur.patientIds.add(pt.id);
                treatCur.paymentsCount += 1;
                ptDetail.totalPaid += amount;
                if (dayPoint) dayPoint.payments += amount;
            }
            byMethod.set(p.method, cur);
            byTreatment.set(procName, treatCur);
        }
    }

    let labCostsTotal = 0;
    const byLabVendor = new Map<string, { labName: string; ordersCount: number; totalCost: number }>();

    for (const o of labOrdersSorted) {
        labCostsTotal += o.cost;
        const effectiveDate = o.receivedDate ?? o.sentDate;
        const dayPoint = dailyMap.get(getKarachiDateKey(effectiveDate));
        if (dayPoint) dayPoint.labCosts += o.cost;

        const vendorKey = o.labName.trim().toLowerCase();
        const vendorCur = byLabVendor.get(vendorKey) ?? {
            labName: o.labName.trim(),
            ordersCount: 0,
            totalCost: 0,
        };
        vendorCur.ordersCount += 1;
        vendorCur.totalCost += o.cost;
        byLabVendor.set(vendorKey, vendorCur);

        const doc =
            o.doctor ??
            o.appointment?.doctor ??
            o.appointment?.checkedOutByDoctor ??
            o.patient?.primaryDoctor ??
            null;
        const docAcc = ensureDoctor({
            id: doc?.id ?? null,
            name: doc?.name ?? "Unassigned",
            specialty: doc?.specialty ?? "No doctor linked",
        });
        docAcc.labCosts += o.cost;
    }

    let expensesTotal = 0;
    const byExpenseCategory = new Map<string, number>();
    for (const e of expenses) {
        expensesTotal += e.amount;
        byExpenseCategory.set(e.category, (byExpenseCategory.get(e.category) || 0) + e.amount);
        const dayPoint = dailyMap.get(getKarachiDateKey(e.expenseDate));
        if (dayPoint) dayPoint.expenses += e.amount;
    }

    const dailySeries = Array.from(dailyMap.values()).map((d) => ({
        ...d,
        netProfit: d.payments - d.refunds - d.labCosts - d.expenses,
    }));

    const { netRevenue, profit } = calculateCashBasisProfit({
        paymentsTotal,
        refundsTotal,
        labCostsTotal,
        expensesTotal,
    });

    const profitMarginPercent = netRevenue > 0 ? Math.round((profit / netRevenue) * 1000) / 10 : 0;

    const allUniquePatientsSet = new Set<string>();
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
            const uniquePatients = d.patientIds.size;
            for (const pid of d.patientIds) allUniquePatientsSet.add(pid);
            let newPatients = 0;
            let returningPatients = 0;
            for (const pid of d.patientIds) {
                if (returningPatientSet.has(pid)) returningPatients += 1;
                else newPatients += 1;
            }
            const topProcedures = Array.from(d.procedureCounts.entries())
                .map(([name, count]) => ({ name, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 3);
            const patientsList: DoctorPatientDetail[] = Array.from(d.patientsMap.values())
                .map(({ procedureSet, ...rest }) => ({
                    ...rest,
                    procedures: Array.from(procedureSet),
                }))
                .sort((a, b) => b.totalPaid - a.totalPaid || b.visitsCount - a.visitsCount);

            return {
                doctorId: d.doctorId,
                doctorName: d.doctorName,
                specialty: d.specialty,
                totalAppointments: d.totalAppointments,
                completedVisits: d.completedVisits,
                cancelledOrMissed: d.cancelledOrMissed,
                uniquePatients,
                newPatients,
                returningPatients,
                payments: d.payments,
                refunds: d.refunds,
                net,
                labCosts: d.labCosts,
                netAfterLab: net - d.labCosts,
                avgRevenuePerPatient: uniquePatients > 0 ? Math.round(net / uniquePatients) : 0,
                topProcedures,
                patientsList,
            };
        })
        .sort((a, b) => b.net - a.net || b.uniquePatients - a.uniquePatients || a.doctorName.localeCompare(b.doctorName));

    const treatmentBreakdown: TreatmentRevenueRow[] = Array.from(byTreatment.entries())
        .map(([treatmentName, vals]) => ({
            treatmentName,
            revenue: Math.max(0, vals.revenue),
            patientsCount: vals.patientIds.size,
            paymentsCount: vals.paymentsCount,
            sharePercent: netRevenue > 0 ? Math.max(0, Math.round((vals.revenue / netRevenue) * 100)) : 0,
        }))
        .filter((t) => t.revenue > 0 || t.paymentsCount > 0)
        .sort((a, b) => b.revenue - a.revenue);

    const labVendorBreakdown = Array.from(byLabVendor.values()).sort(
        (a, b) => b.totalCost - a.totalCost || a.labName.localeCompare(b.labName)
    );

    const labOrders = labOrdersSorted.map((o) => {
        const effectiveDate = o.receivedDate ?? o.sentDate;
        const doc =
            o.doctor ??
            o.appointment?.doctor ??
            o.appointment?.checkedOutByDoctor ??
            o.patient?.primaryDoctor ??
            null;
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
    });

    const recentExpenses = expenses.map((e) => ({
        id: e.id,
        date: e.expenseDate.toISOString(),
        title: e.title,
        category: e.category,
        method: e.method,
        vendor: e.vendor ?? null,
        notes: e.notes ?? null,
        amount: e.amount,
    }));

    const recentPayments = payments.map((p) => {
        const doc =
            p.appointment?.doctor ??
            p.appointment?.checkedOutByDoctor ??
            p.patientTreatment.patient.primaryDoctor ??
            null;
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
            doctorName: paymentDoctorNames(p.invoice?.items, doc?.name ?? null),
            refundedPaymentId: p.refundedPaymentId,
            priorRefunded: p.refunds.reduce((s, r) => s + r.amount, 0),
        };
    });

    return {
        startDateKey,
        endDateKey,
        selectedDoctorId: cleanDoctorId ?? "all",
        doctorsList: activeDoctors,
        paymentsTotal,
        refundsTotal,
        netRevenue,
        labCostsTotal,
        labOrdersCount: labOrdersSorted.length,
        expensesTotal,
        profit,
        profitMarginPercent,
        totalUniquePatients: allUniquePatientsSet.size,
        dailySeries,
        doctorBreakdown,
        treatmentBreakdown,
        labVendorBreakdown,
        labOrders,
        labOrdersPage: paginateArray(labOrders, 1, 15),
        methodBreakdown: ALL_PAYMENT_METHODS.map((m) => {
            const vals = byMethod.get(m.value) || { payments: 0, refunds: 0 };
            return { method: m.value, label: m.label, ...vals, net: vals.payments - vals.refunds };
        }).filter((r) => r.payments > 0 || r.refunds > 0 || r.method === "CASH"),
        expenseBreakdown: Array.from(byExpenseCategory.entries())
            .map(([category, amount]) => ({ category, amount }))
            .sort((a, b) => b.amount - a.amount),
        recentExpenses,
        expensesPage: paginateArray(recentExpenses, 1, 15),
        recentPayments,
        paymentsPage: paginateArray(recentPayments, 1, 15),
    };
}

export async function getPaginatedProfitPayments(params: {
    startDateKey: string;
    endDateKey: string;
    doctorId?: string;
    method?: string;
    search?: string;
    page?: number;
    pageSize?: number;
}) {
    const startUtc = getKarachiBoundsForDateKey(params.startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(params.endDateKey).endUtc;
    const cleanDoctorId = params.doctorId && params.doctorId !== "all" ? params.doctorId : undefined;
    const cleanMethod = params.method && params.method !== "all" ? params.method : undefined;
    const search = params.search?.trim();
    const { page, pageSize } = normalizePageParams(params.page, params.pageSize);

    const where: Record<string, unknown> = {
        date: { gte: startUtc, lte: endUtc },
    };
    const andClauses: Record<string, unknown>[] = [];
    const docFilter = buildDoctorFilterForPayment(cleanDoctorId);
    if (docFilter) andClauses.push(docFilter);
    if (cleanMethod) where.method = cleanMethod;
    if (search) {
        andClauses.push({
            OR: [
                { patientTreatment: { patient: { name: { contains: search, mode: "insensitive" } } } },
                { patientTreatment: { treatment: { name: { contains: search, mode: "insensitive" } } } },
                { notes: { contains: search, mode: "insensitive" } },
            ],
        });
    }
    if (andClauses.length > 0) where.AND = andClauses;

    const [total, rows] = await Promise.all([
        prisma.payment.count({ where }),
        prisma.payment.findMany({
            where,
            include: {
                appointment: {
                    select: {
                        doctor: { select: { id: true, name: true } },
                        checkedOutByDoctor: { select: { id: true, name: true } },
                    },
                },
                patientTreatment: {
                    select: {
                        patient: { select: { id: true, name: true, primaryDoctor: { select: { id: true, name: true } } } },
                        treatment: { select: { name: true } },
                    },
                },
                invoice: { select: { items: { select: { performedByDoctor: { select: { name: true } } } } } },
                refunds: { where: { type: "REFUND" }, select: { amount: true } },
            },
            orderBy: { date: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    const items = rows.map((p) => {
        const doc =
            p.appointment?.doctor ??
            p.appointment?.checkedOutByDoctor ??
            p.patientTreatment.patient.primaryDoctor ??
            null;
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
            doctorName: paymentDoctorNames(p.invoice?.items, doc?.name ?? null),
            refundedPaymentId: p.refundedPaymentId,
            priorRefunded: p.refunds.reduce((s, r) => s + r.amount, 0),
        };
    });

    return buildPaginatedResult(items, total, page, pageSize);
}

export async function getPaginatedProfitLabOrders(params: {
    startDateKey: string;
    endDateKey: string;
    doctorId?: string;
    page?: number;
    pageSize?: number;
}) {
    const startUtc = getKarachiBoundsForDateKey(params.startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(params.endDateKey).endUtc;
    const cleanDoctorId = params.doctorId && params.doctorId !== "all" ? params.doctorId : undefined;
    const { page, pageSize } = normalizePageParams(params.page, params.pageSize);

    const andClauses: Record<string, unknown>[] = [
        {
            OR: [
                { receivedDate: { gte: startUtc, lte: endUtc } },
                { receivedDate: null, sentDate: { gte: startUtc, lte: endUtc } },
            ],
        },
    ];
    const docFilter = buildDoctorFilterForLabOrder(cleanDoctorId);
    if (docFilter) andClauses.push(docFilter);

    const where = {
        status: { in: ["SENT", "IN_PROGRESS", "RECEIVED", "DELIVERED"] as ("SENT" | "IN_PROGRESS" | "RECEIVED" | "DELIVERED")[] },
        cost: { gt: 0 },
        AND: andClauses,
    };

    const [total, rows] = await Promise.all([
        prisma.labOrder.count({ where }),
        prisma.labOrder.findMany({
            where,
            include: {
                patient: { select: { id: true, name: true, patientCode: true, primaryDoctor: { select: { name: true } } } },
                doctor: { select: { name: true } },
                appointment: {
                    select: {
                        doctor: { select: { name: true } },
                        checkedOutByDoctor: { select: { name: true } },
                        treatment: { select: { name: true } },
                    },
                },
            },
            orderBy: [{ receivedDate: "desc" }, { sentDate: "desc" }],
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    const items = rows.map((o) => {
        const effectiveDate = o.receivedDate ?? o.sentDate;
        const doc =
            o.doctor ??
            o.appointment?.doctor ??
            o.appointment?.checkedOutByDoctor ??
            o.patient?.primaryDoctor ??
            null;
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
    });

    return buildPaginatedResult(items, total, page, pageSize);
}

export async function getPaginatedProfitExpenses(params: {
    startDateKey: string;
    endDateKey: string;
    page?: number;
    pageSize?: number;
}) {
    const startUtc = getKarachiBoundsForDateKey(params.startDateKey).startUtc;
    const endUtc = getKarachiBoundsForDateKey(params.endDateKey).endUtc;
    const { page, pageSize } = normalizePageParams(params.page, params.pageSize);
    const where = { deletedAt: null, expenseDate: { gte: startUtc, lte: endUtc } };

    const [total, rows] = await Promise.all([
        prisma.expense.count({ where }),
        prisma.expense.findMany({
            where,
            select: { id: true, title: true, category: true, amount: true, method: true, vendor: true, notes: true, expenseDate: true },
            orderBy: { expenseDate: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
        }),
    ]);

    const items = rows.map((e) => ({
        id: e.id,
        date: e.expenseDate.toISOString(),
        title: e.title,
        category: e.category,
        method: e.method,
        vendor: e.vendor ?? null,
        notes: e.notes ?? null,
        amount: e.amount,
    }));

    return buildPaginatedResult(items, total, page, pageSize);
}
