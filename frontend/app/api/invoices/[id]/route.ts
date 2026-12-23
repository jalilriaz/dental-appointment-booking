import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { assertDayNotClosed } from "@/lib/services/closingLock";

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
            { error: lockErr instanceof Error ? lockErr.message : "Day is closed and locked." },
            { status: 409 }
        );
    }

    const existing = await prisma.invoice.findUnique({
        where: { id },
        include: {
            items: { select: { treatmentId: true }, take: 1 },
            payments: { select: { patientTreatmentId: true }, take: 1 },
        },
    });

    if (!existing) {
        return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    const addedTotal = parsed.data.payments.reduce((s, p) => s + p.amount, 0);
    const nextPaid = existing.paidAmount + addedTotal;
    const nextDue = Math.max(0, existing.grandTotal - nextPaid);
    const nextAdvance = Math.max(0, nextPaid - existing.grandTotal);
    const nextStatus = nextDue === 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "UNPAID";

    let targetPtId = existing.payments[0]?.patientTreatmentId || null;
    if (!targetPtId) {
        const treatmentId =
            existing.items[0]?.treatmentId ||
            (
                await prisma.treatment.findFirst({
                    where: { isActive: true, deletedAt: null },
                    select: { id: true },
                })
            )?.id;
        if (!treatmentId) {
            return NextResponse.json({ error: "No active treatment configured for ledger." }, { status: 400 });
        }
        const pt = await prisma.patientTreatment.create({
            data: {
                patientId: existing.patientId,
                treatmentId,
                totalCost: existing.grandTotal,
                totalSessions: 1,
                clinicalStatus: "COMPLETED",
                financialStatus: nextDue === 0 ? "FULLY_PAID" : "PARTIALLY_PAID",
                status: nextDue === 0 ? "FULLY_PAID" : "COMPLETED",
            },
            select: { id: true },
        });
        targetPtId = pt.id;
    }

    const updated = await prisma.$transaction(async (tx) => {
        for (const p of parsed.data.payments) {
            await tx.payment.create({
                data: {
                    amount: p.amount,
                    type: "PAYMENT",
                    method: p.method,
                    date: now,
                    notes: p.notes?.trim() || `Balance payment for Invoice #${existing.invoiceNumber}`,
                    recordedById: auth.user.id,
                    patientTreatmentId: targetPtId!,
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

        return tx.invoice.findUnique({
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
    });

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

