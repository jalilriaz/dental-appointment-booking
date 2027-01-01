import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import { DUPLICATE_WINDOW_MS, lockPatientMoney, MoneyRuleError } from "@/lib/services/moneyGuards";

const addPaymentSchema = z.object({
    payments: z
        .array(
            z.object({
                amount: z.coerce.number().int().min(1).max(50_000_000),
                method: z
                    .enum(["CASH", "CARD", "ONLINE", "BANK_TRANSFER", "JAZZCASH", "EASYPAISA"])
                    .default("CASH"),
                notes: z.string().trim().max(240).optional().nullable(),
            })
        )
        .min(1, "Enter at least one payment amount"),
});

// Required role: ADMIN or STAFF
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    const invoice = await prisma.invoice.findUnique({
        where: { id },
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
                include: { performedByDoctor: { select: { id: true, name: true } } },
                orderBy: { createdAt: "asc" },
            },
            payments: {
                select: { id: true, amount: true, method: true, type: true, date: true, notes: true },
                orderBy: { date: "asc" },
            },
        },
    });

    if (!invoice) {
        return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }
    return NextResponse.json({ invoice });
}

// Required role: ADMIN or STAFF (record follow-up / split payment on an existing due invoice)
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    const parsed = addPaymentSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
        return NextResponse.json(
            { error: parsed.error.issues[0]?.message || "Invalid payment payload." },
            { status: 400 }
        );
    }

    const now = new Date();
    try {
        await assertDayNotClosed(now);
    } catch (lockErr) {
        return NextResponse.json(
            { error: safeMessage(lockErr, "Day is closed and locked.") },
            { status: 409 }
        );
    }

    const target = await prisma.invoice.findUnique({ where: { id }, select: { patientId: true } });
    if (!target) {
        return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    const addedTotal = parsed.data.payments.reduce((s, p) => s + p.amount, 0);

    // Balance, ledger plan and payments are all read and written under one lock
    const run = () => prisma.$transaction(async (tx) => {
        await lockPatientMoney(tx, target.patientId);
        const existing = await tx.invoice.findUniqueOrThrow({
            where: { id },
            include: {
                items: { select: { treatmentId: true }, take: 1 },
                payments: { select: { patientTreatmentId: true, amount: true, method: true, type: true, date: true } },
                appointment: { select: { patientTreatmentId: true } },
            },
        });

        if (addedTotal > existing.dueAmount) {
            throw new MoneyRuleError(`Only Rs. ${existing.dueAmount.toLocaleString("en-PK")} is still due on this invoice.`);
        }
        const since = now.getTime() - DUPLICATE_WINDOW_MS;
        const repeated = parsed.data.payments.some((p) =>
            existing.payments.some((e) => e.type === "PAYMENT" && e.amount === p.amount && e.method === p.method && e.date.getTime() > since)
        );
        if (repeated) throw new MoneyRuleError("This payment was just recorded. Refresh to see it.", 409);

        const nextPaid = existing.paidAmount + addedTotal;
        const nextDue = Math.max(0, existing.grandTotal - nextPaid);
        const nextAdvance = Math.max(0, nextPaid - existing.grandTotal);
        const nextStatus = nextDue === 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";
        const planState = {
            financialStatus: nextDue === 0 ? ("FULLY_PAID" as const) : ("PARTIALLY_PAID" as const),
            status: nextDue === 0 ? ("FULLY_PAID" as const) : ("COMPLETED" as const),
        };

        let targetPtId = existing.payments[0]?.patientTreatmentId || existing.appointment?.patientTreatmentId || null;
        if (!targetPtId) {
            const treatmentId =
                existing.items[0]?.treatmentId ||
                (await tx.treatment.findFirst({ where: { isActive: true, deletedAt: null }, select: { id: true } }))?.id;
            if (!treatmentId) throw new MoneyRuleError("No active treatment configured for ledger.");
            const pt = await tx.patientTreatment.create({
                data: {
                    patientId: existing.patientId,
                    treatmentId,
                    totalCost: existing.grandTotal,
                    totalSessions: 1,
                    clinicalStatus: "COMPLETED",
                    ...planState,
                },
                select: { id: true },
            });
            targetPtId = pt.id;
            if (existing.appointmentId) {
                await tx.appointment.update({
                    where: { id: existing.appointmentId },
                    data: { patientTreatmentId: pt.id, sessionNumber: 1, sessionLabel: "Single Visit" },
                });
            }
        } else {
            await tx.patientTreatment.update({ where: { id: targetPtId }, data: planState });
        }

        if (existing.appointmentId) {
            await tx.appointment.update({ where: { id: existing.appointmentId }, data: { amountPaid: { increment: addedTotal } } });
        }

        for (const p of parsed.data.payments) {
            await tx.payment.create({
                data: {
                    amount: p.amount,
                    type: "PAYMENT",
                    method: p.method,
                    date: now,
                    notes: p.notes?.trim() || `Balance payment for Invoice #${existing.invoiceNumber}`,
                    recordedById: auth.user.id,
                    patientTreatmentId: targetPtId,
                    appointmentId: existing.appointmentId || null,
                    invoiceId: existing.id,
                },
            });
        }

        await tx.invoice.update({
            where: { id: existing.id },
            data: {
                paidAmount: nextPaid,
                dueAmount: nextDue,
                advanceAmount: nextAdvance,
                status: nextStatus,
            },
        });

        const invoice = await tx.invoice.findUnique({
            where: { id: existing.id },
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
                    include: { performedByDoctor: { select: { id: true, name: true } } },
                    orderBy: { createdAt: "asc" },
                },
                payments: {
                    select: { id: true, amount: true, method: true, type: true, date: true, notes: true },
                    orderBy: { date: "asc" },
                },
            },
        });
        return { invoice, existing, nextPaid, nextDue, nextStatus };
    });

    let result: Awaited<ReturnType<typeof run>>;
    try {
        result = await run();
    } catch (err) {
        if (err instanceof MoneyRuleError) return NextResponse.json({ error: err.message }, { status: err.status });
        console.error("Invoice payment failed:", err);
        return NextResponse.json({ error: "Failed to record payment." }, { status: 500 });
    }
    const { invoice: updated, existing, nextPaid, nextDue, nextStatus } = result;

    await logFrontendAudit({
        userId: auth.user.id,
        role: auth.user.role,
        action: "INVOICE_PAYMENT",
        entity: "Invoice",
        entityId: existing.id,
        oldValue: { paidAmount: existing.paidAmount, dueAmount: existing.dueAmount, status: existing.status },
        newValue: { paidAmount: nextPaid, dueAmount: nextDue, status: nextStatus, addedTotal },
    });

    return NextResponse.json({ success: true, invoice: updated });
}

