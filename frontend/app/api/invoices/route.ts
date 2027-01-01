import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import { calculateInvoiceTotals } from "@/lib/services/invoiceMath";
import {
    assertWithinStaffDiscountCap,
    DUPLICATE_WINDOW_MS,
    lockPatientMoney,
    MoneyRuleError,
} from "@/lib/services/moneyGuards";

const PAYMENT_METHOD_ENUM = z.enum([
    "CASH",
    "CARD",
    "ONLINE",
    "BANK_TRANSFER",
    "JAZZCASH",
    "EASYPAISA",
]);

const invoiceItemSchema = z.object({
    treatmentId: z.string().uuid().optional().nullable(),
    description: z.string().trim().min(1, "Item description is required").max(200),
    detail: z.string().trim().max(300).optional().nullable(),
    rate: z.coerce.number().int().min(0).max(50_000_000),
    quantity: z.coerce.number().int().min(1).max(100).default(1),
    discountValue: z.coerce.number().int().min(0).max(50_000_000).default(0),
    discountType: z.enum(["AMOUNT", "PERCENT"]).default("AMOUNT"),
    performedByDoctorId: z.string().uuid().optional().nullable(),
});

const invoicePaymentSchema = z.object({
    amount: z.coerce.number().int().min(1, "Payment amount must be at least Rs. 1").max(50_000_000),
    method: PAYMENT_METHOD_ENUM.default("CASH"),
    notes: z.string().trim().max(240).optional().nullable(),
});

const createInvoiceSchema = z.object({
    patientId: z.string().uuid("Patient ID is required"),
    appointmentId: z.string().uuid().optional().nullable(),
    items: z.array(invoiceItemSchema).min(1, "Add at least one procedure/item to the invoice"),
    extraDiscountValue: z.coerce.number().int().min(0).max(50_000_000).default(0),
    extraDiscountType: z.enum(["AMOUNT", "PERCENT"]).default("AMOUNT"),
    payments: z.array(invoicePaymentSchema).default([]),
    notes: z.string().trim().max(1000).optional().nullable(),
});

// Required role: ADMIN or STAFF (DOCTOR strictly blocked with 403)
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { searchParams } = new URL(req.url);
    const patientId = searchParams.get("patientId") || undefined;

    const [invoices, settings] = await Promise.all([
        prisma.invoice.findMany({
            where: patientId ? { patientId } : undefined,
            include: {
                patient: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        patientCode: true,
                        gender: true,
                        dateOfBirth: true,
                    },
                },
                createdBy: { select: { id: true, name: true } },
                items: {
                    include: {
                        performedByDoctor: { select: { id: true, name: true } },
                    },
                    orderBy: { createdAt: "asc" },
                },
                payments: {
                    select: { id: true, amount: true, method: true, type: true, date: true, notes: true },
                    orderBy: { date: "asc" },
                },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
        }),
        prisma.systemSettings.findUnique({
            where: { id: "settings" },
            select: { staffMaxDiscountPercent: true },
        }),
    ]);

    return NextResponse.json({
        invoices,
        staffMaxDiscountPercent: settings?.staffMaxDiscountPercent ?? 10,
        userRole: auth.user.role,
    });
}

// Required role: ADMIN or STAFF (DOCTOR strictly blocked with 403)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const parsed = createInvoiceSchema.safeParse(await req.json().catch(() => ({})));
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid invoice payload" },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const [patient, settings] = await Promise.all([
            prisma.user.findFirst({
                where: { id: data.patientId, role: "PATIENT", deletedAt: null },
                select: { id: true, name: true, phone: true, patientCode: true, gender: true, dateOfBirth: true },
            }),
            prisma.systemSettings.findUnique({
                where: { id: "settings" },
                select: { staffMaxDiscountPercent: true },
            }),
        ]);

        if (!patient) {
            return NextResponse.json({ error: "Patient not found." }, { status: 404 });
        }

        const totals = calculateInvoiceTotals({
            items: data.items,
            extraDiscountValue: data.extraDiscountValue,
            extraDiscountType: data.extraDiscountType,
            payments: data.payments,
        });

        const now = new Date();
        if (data.payments.length > 0) {
            try {
                await assertDayNotClosed(now);
            } catch (lockErr) {
                return NextResponse.json(
                    { error: safeMessage(lockErr, "Day is closed and locked.") },
                    { status: 409 }
                );
            }
        }

        // Resolve a valid treatmentId for the unified PatientTreatment / Payment ledger
        const firstItemTreatmentId = data.items.find((i) => i.treatmentId)?.treatmentId || null;
        let ledgerTreatmentId = firstItemTreatmentId;
        if (!ledgerTreatmentId) {
            const fallbackTreatment = await prisma.treatment.findFirst({
                where: { isActive: true, deletedAt: null },
                orderBy: { price: "asc" },
                select: { id: true },
            });
            ledgerTreatmentId = fallbackTreatment?.id || null;
        }

        const created = await prisma.$transaction(async (tx) => {
            await lockPatientMoney(tx, patient.id);

            const duplicate = await tx.invoice.findFirst({
                where: {
                    patientId: patient.id,
                    createdById: auth.user.id,
                    grandTotal: totals.grandTotal,
                    paidAmount: totals.paidAmount,
                    createdAt: { gt: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
                },
                select: { invoiceNumber: true },
            });
            if (duplicate) {
                throw new MoneyRuleError(`Invoice #${duplicate.invoiceNumber} was just created with these amounts. Check it before adding another.`, 409);
            }

            // A visit can be billed once, by its own patient
            const visit = data.appointmentId
                ? await tx.appointment.findFirst({
                      where: { id: data.appointmentId, patientId: patient.id },
                      select: {
                          status: true,
                          price: true,
                          discount: true,
                          checkoutTime: true,
                          treatment: { select: { price: true } },
                          treatmentId: true,
                          patientTreatmentId: true,
                          invoices: { select: { invoiceNumber: true }, take: 1 },
                          payments: { select: { id: true }, take: 1 },
                          patientTreatment: {
                              select: { _count: { select: { appointments: true, payments: true } } },
                          },
                      },
                  })
                : null;
            if (data.appointmentId) {
                if (!visit) throw new MoneyRuleError("That visit does not belong to this patient.", 404);
                if (visit.status === "CANCELLED") throw new MoneyRuleError("A cancelled visit cannot be invoiced.");
                if (visit.invoices.length > 0) {
                    throw new MoneyRuleError(`This visit is already on invoice #${visit.invoices[0].invoiceNumber}. Add payments there.`, 409);
                }
                if (visit.payments.length > 0) {
                    throw new MoneyRuleError("Money was already collected for this visit at checkout. It cannot be billed again.", 409);
                }
                const counts = visit.patientTreatment?._count;
                if (counts && (counts.payments > 0 || counts.appointments > 1)) {
                    throw new MoneyRuleError("This visit belongs to a treatment plan. Record payments on the plan instead.", 409);
                }
            }

            // Staff cap, measured against list price so a lowered rate counts as a discount
            const listed = await tx.treatment.findMany({
                where: { id: { in: data.items.flatMap((i) => (i.treatmentId ? [i.treatmentId] : [])) } },
                select: { id: true, price: true },
            });
            const booked = visit && visit.price > 0 ? visit.price : null;
            const checkedOut = Boolean(visit?.checkoutTime);
            let listPrice = totals.items.reduce((sum, item) => {
                let unit = listed.find((t) => t.id === item.treatmentId)?.price ?? item.rate;
                // Honour a lower booked price, but not one that checkout already discounted
                if (booked && !checkedOut && visit?.treatmentId === item.treatmentId) unit = Math.min(unit, booked);
                return sum + Math.max(unit, item.rate) * item.quantity;
            }, 0);
            // Billing a visit under another line must not drop the price below that visit's own
            let approvedDiscount: number | undefined;
            if (visit) {
                const catalogue = visit.treatment.price;
                const visitList = checkedOut ? Math.max(booked ?? 0, catalogue) : Math.min(booked ?? catalogue, catalogue);
                listPrice = Math.max(listPrice, visitList);
                if (checkedOut && booked) approvedDiscount = visitList - (booked - (visit.discount || 0));
            }
            await assertWithinStaffDiscountCap(tx, { role: auth.user.role, listPrice, agreedTotal: totals.grandTotal, approvedDiscount });

            const invoice = await tx.invoice.create({
                data: {
                    patientId: patient.id,
                    appointmentId: data.appointmentId || null,
                    subTotal: totals.subTotal,
                    itemDiscount: totals.itemDiscount,
                    extraDiscount: totals.extraDiscount,
                    discount: totals.totalDiscount,
                    grandTotal: totals.grandTotal,
                    paidAmount: totals.paidAmount,
                    dueAmount: totals.dueAmount,
                    advanceAmount: totals.advanceAmount,
                    status: totals.status,
                    notes: data.notes?.trim() || null,
                    createdById: auth.user.id,
                    items: {
                        create: totals.items.map((item) => ({
                            treatmentId: item.treatmentId || null,
                            description: item.description,
                            detail: item.detail?.trim() || null,
                            rate: item.rate,
                            quantity: item.quantity,
                            discountValue: item.discountValue,
                            discountType: item.discountType,
                            discountAmount: item.discountAmount,
                            amount: item.amount,
                            performedByDoctorId: item.performedByDoctorId || null,
                        })),
                    },
                },
            });

            if (data.payments.length > 0 && ledgerTreatmentId) {
                // Attach to appointment's PatientTreatment if present, otherwise create one linked ledger record
                let patientTreatmentId: string | null = visit?.patientTreatmentId || null;

                if (!patientTreatmentId) {
                    const pt = await tx.patientTreatment.create({
                        data: {
                            patientId: patient.id,
                            treatmentId: ledgerTreatmentId,
                            totalCost: totals.grandTotal,
                            totalSessions: 1,
                            clinicalStatus: "COMPLETED",
                            financialStatus:
                                totals.dueAmount === 0
                                    ? "FULLY_PAID"
                                    : totals.paidAmount > 0
                                      ? "PARTIALLY_PAID"
                                      : "UNPAID",
                            status: totals.dueAmount === 0 ? "FULLY_PAID" : "COMPLETED",
                        },
                        select: { id: true },
                    });
                    patientTreatmentId = pt.id;
                    // Link the visit so its balance is counted once, through this plan
                    if (data.appointmentId) {
                        await tx.appointment.update({
                            where: { id: data.appointmentId },
                            data: { patientTreatmentId: pt.id, sessionNumber: 1, sessionLabel: "Single Visit" },
                        });
                    }
                }

                for (const p of data.payments) {
                    await tx.payment.create({
                        data: {
                            amount: p.amount,
                            type: "PAYMENT",
                            method: p.method,
                            date: now,
                            notes: p.notes?.trim() || `Invoice #${invoice.invoiceNumber}`,
                            recordedById: auth.user.id,
                            patientTreatmentId,
                            appointmentId: data.appointmentId || null,
                            invoiceId: invoice.id,
                        },
                    });
                }
            }

            // The visit's existing single-visit plan takes the invoiced total
            if (visit?.patientTreatmentId) {
                const settled = totals.dueAmount === 0;
                await tx.patientTreatment.update({
                    where: { id: visit.patientTreatmentId },
                    data: {
                        totalCost: totals.grandTotal,
                        financialStatus: settled ? "FULLY_PAID" : totals.paidAmount > 0 ? "PARTIALLY_PAID" : "UNPAID",
                        status: settled ? "FULLY_PAID" : "COMPLETED",
                    },
                });
            }

            if (data.appointmentId) {
                const primaryDoctorId = data.items.find((i) => i.performedByDoctorId)?.performedByDoctorId;
                await tx.appointment.update({
                    where: { id: data.appointmentId },
                    data: {
                        status: "COMPLETED",
                        price: totals.subTotal,
                        discount: totals.totalDiscount,
                        amountPaid: totals.paidAmount,
                        checkoutTime: now,
                        ...(primaryDoctorId ? { doctorId: primaryDoctorId } : {}),
                    },
                });
            }

            return tx.invoice.findUnique({
                where: { id: invoice.id },
                include: {
                    patient: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            patientCode: true,
                            gender: true,
                            dateOfBirth: true,
                        },
                    },
                    createdBy: { select: { id: true, name: true } },
                    items: {
                        include: {
                            performedByDoctor: { select: { id: true, name: true } },
                        },
                        orderBy: { createdAt: "asc" },
                    },
                    payments: {
                        select: { id: true, amount: true, method: true, type: true, date: true, notes: true },
                        orderBy: { date: "asc" },
                    },
                },
            });
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "CREATE_INVOICE",
            entity: "Invoice",
            entityId: created?.id || null,
            newValue: {
                invoiceNumber: created?.invoiceNumber,
                patientId: patient.id,
                itemCount: totals.items.length,
                subTotal: totals.subTotal,
                discount: totals.totalDiscount,
                grandTotal: totals.grandTotal,
                paidAmount: totals.paidAmount,
                dueAmount: totals.dueAmount,
                paymentModes: data.payments.map((p) => `${p.method}:${p.amount}`),
            },
        });

        return NextResponse.json({ success: true, invoice: created }, { status: 201 });
    } catch (err) {
        return NextResponse.json(
            { error: safeMessage(err, "Failed to create invoice.") },
            { status: err instanceof MoneyRuleError ? err.status : 500 }
        );
    }
}

