import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { logAudit } from '../lib/audit';
import { z } from 'zod';
import { getKarachiTodayStr } from '../lib/timezone';
import { assertWithinStaffDiscountCap, DUPLICATE_WINDOW_MS, lockPatientMoney, MoneyRuleError } from '../lib/moneyRules';

import { withoutMoney } from '../lib/withoutMoney';
const router = Router();

const paymentMethod = z.enum(['CASH', 'CARD', 'ONLINE', 'BANK_TRANSFER', 'JAZZCASH', 'EASYPAISA']);

const createPlanSchema = z.object({
    patientId: z.string().min(1),
    treatmentId: z.string().min(1),
    totalCost: z.number().int().min(0).max(50_000_000),
    initialPayment: z.number().int().min(0).max(50_000_000).default(0),
    method: paymentMethod.default('CASH'),
    notes: z.string().max(240).optional().nullable(),
    totalSessions: z.coerce.number().int().min(1).max(100).default(1),
});

const installmentSchema = z.object({
    amount: z.number().int().min(1).max(50_000_000),
    method: paymentMethod.default('CASH'),
    notes: z.string().max(240).optional().nullable(),
    appointmentId: z.string().optional().nullable(),
});

async function assertTodayIsOpen() {
    // DailyClosing.closingDate is the Karachi calendar date stored at UTC midnight
    const closingDateUtc = new Date(`${getKarachiTodayStr()}T00:00:00.000Z`);
    const closing = await prisma.dailyClosing.findUnique({ where: { closingDate: closingDateUtc }, select: { status: true } });
    if (closing?.status === 'APPROVED') {
        throw new MoneyRuleError('Today is closed and locked. Reopen Daily Closing before recording payments.', 409);
    }
}

const sendMoneyError = (res: Response, error: unknown, fallback: string) => {
    if (error instanceof MoneyRuleError) {
        return res.status(error.status).json({ error: error.message });
    }
    console.error(fallback, error);
    return res.status(500).json({ error: fallback });
};

// POST /api/patient-treatments - Create new patient treatment plan (ADMIN/STAFF only: it sets prices and takes money)
router.post('/', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const parsed = createPlanSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Enter a valid patient, treatment and whole-rupee amounts.' });
        }
        const { patientId, treatmentId, totalCost, initialPayment, method, notes, totalSessions } = parsed.data;
        if (initialPayment > totalCost) {
            return res.status(400).json({ error: 'The down payment cannot be more than the total cost.' });
        }
        if (initialPayment > 0) await assertTodayIsOpen();

        const isFullyPaid = totalCost > 0 && initialPayment >= totalCost;

        const patientTreatment = await prisma.$transaction(async (tx) => {
            await lockPatientMoney(tx, patientId);

            const patient = await tx.user.findFirst({ where: { id: patientId, role: 'PATIENT', deletedAt: null }, select: { id: true } });
            if (!patient) throw new MoneyRuleError('Patient not found.', 404);
            const treatment = await tx.treatment.findUnique({ where: { id: treatmentId }, select: { price: true } });
            if (!treatment) throw new MoneyRuleError('Treatment not found.', 404);
            await assertWithinStaffDiscountCap(tx, req.user!.role, treatment.price, totalCost);

            const duplicate = await tx.patientTreatment.findFirst({
                where: { patientId, treatmentId, totalCost, startDate: { gt: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
                select: { id: true },
            });
            if (duplicate) throw new MoneyRuleError('This plan was just created. Refresh the page before adding another.', 409);

            return tx.patientTreatment.create({
                data: {
                    patientId,
                    treatmentId,
                    totalCost,
                    totalSessions,
                    clinicalStatus: 'IN_PROGRESS',
                    financialStatus: isFullyPaid ? 'FULLY_PAID' : initialPayment > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
                    status: isFullyPaid ? 'FULLY_PAID' : 'ONGOING',
                    payments: initialPayment > 0 ? {
                        create: {
                            amount: initialPayment,
                            method,
                            notes: notes || 'Initial downpayment',
                            recordedById: req.user!.id,
                        },
                    } : undefined,
                },
                include: {
                    treatment: true,
                    payments: { orderBy: { date: 'asc' } },
                },
            });
        });

        await logAudit({
            userId: req.user!.id,
            action: 'CREATE_TREATMENT_PLAN',
            entity: 'PatientTreatment',
            entityId: patientTreatment.id,
            details: { patientId, totalCost, initialPayment, method },
            ipAddress: req.ip,
        });

        return res.status(201).json(patientTreatment);
    } catch (error) {
        return sendMoneyError(res, error, 'Failed to create patient treatment');
    }
});

// GET /api/patient-treatments/:id - Get complete plan details with payment history
router.get('/:id', requireAuth, requireRole('ADMIN', 'STAFF', 'DOCTOR'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const plan = await prisma.patientTreatment.findUnique({
            where: { id },
            include: {
                treatment: true,
                patient: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        patientCode: true,
                        gender: true,
                        dateOfBirth: true,
                        primaryDoctorId: true,
                    },
                },
                payments: {
                    orderBy: { date: 'asc' },
                },
                appointments: {
                    orderBy: { startTime: 'asc' },
                    select: {
                        id: true,
                        doctorId: true,
                        startTime: true,
                        status: true,
                        sessionNumber: true,
                        sessionLabel: true,
                        amountPaid: true,
                        doctor: { select: { id: true, name: true, role: true } },
                    },
                },
            },
        });

        if (!plan) {
            return res.status(404).json({ error: 'Treatment plan not found' });
        }

        if (req.user?.role === 'DOCTOR') {
            const docId = req.user.doctorId;
            const hasAccess =
                Boolean(docId) &&
                (plan.patient.primaryDoctorId === docId || plan.appointments.some((a) => a.doctorId === docId));
            if (!hasAccess) {
                return res.status(403).json({ error: 'Forbidden: Not your patient' });
            }
        }

        const totalPaid = Math.max(
            0,
            plan.payments.reduce((sum, p) => sum + (p.type === 'REFUND' ? -p.amount : p.amount), 0)
        );
        const remainingDue = Math.max(0, plan.totalCost - totalPaid);

        const detail = { ...plan, totalPaid, remainingDue };
        return res.json(req.user?.role === 'DOCTOR' ? withoutMoney(detail) : detail);
    } catch (error) {
        console.error('Error fetching treatment plan:', error);
        return res.status(500).json({ error: 'Failed to fetch treatment plan' });
    }
});

// POST /api/patient-treatments/:id/payments - Record installment payment
router.post('/:id/payments', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const parsed = installmentSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Invalid payment amount or method' });
        }
        const { amount, method, notes, appointmentId } = parsed.data;
        await assertTodayIsOpen();

        const plan = await prisma.patientTreatment.findUnique({ where: { id }, select: { patientId: true } });
        if (!plan) {
            return res.status(404).json({ error: 'Treatment plan not found' });
        }

        const result = await prisma.$transaction(async (tx) => {
            await lockPatientMoney(tx, plan.patientId);
            await tx.$executeRaw`SELECT 1 FROM "PatientTreatment" WHERE id = ${id} FOR UPDATE`;

            const current = await tx.patientTreatment.findUniqueOrThrow({ where: { id }, include: { payments: true } });
            const paid = current.payments.reduce((sum, p) => sum + (p.type === 'REFUND' ? -p.amount : p.amount), 0);
            const remaining = Math.max(0, current.totalCost - Math.max(0, paid));
            if (amount > remaining) {
                throw new MoneyRuleError(`Only Rs. ${remaining.toLocaleString('en-PK')} is still due on this plan.`);
            }
            const duplicate = current.payments.some(
                (p) => p.type === 'PAYMENT' && p.amount === amount && p.method === method && p.date.getTime() > Date.now() - DUPLICATE_WINDOW_MS
            );
            if (duplicate) throw new MoneyRuleError('This payment was just recorded. Refresh the page to see it.', 409);

            if (appointmentId) {
                const appointment = await tx.appointment.findFirst({ where: { id: appointmentId, patientId: current.patientId }, select: { id: true } });
                if (!appointment) throw new MoneyRuleError('That visit does not belong to this patient.');
            }

            const payment = await tx.payment.create({
                data: {
                    patientTreatmentId: id,
                    amount,
                    method,
                    notes: notes || null,
                    appointmentId: appointmentId || null,
                    recordedById: req.user?.id || null,
                },
            });

            const totalPaid = Math.max(0, paid) + amount;
            const isFullyPaid = totalPaid >= current.totalCost;
            await tx.patientTreatment.update({
                where: { id },
                data: {
                    financialStatus: isFullyPaid ? 'FULLY_PAID' : 'PARTIALLY_PAID',
                    status: isFullyPaid ? 'FULLY_PAID' : 'ONGOING',
                },
            });

            return { payment, totalPaid, remainingDue: Math.max(0, current.totalCost - totalPaid), isFullyPaid };
        });

        await logAudit({
            userId: req.user!.id,
            action: 'RECORD_PAYMENT',
            entity: 'Payment',
            entityId: result.payment.id,
            details: { patientTreatmentId: id, appointmentId: appointmentId || null, amount, method },
            ipAddress: req.ip,
        });

        return res.status(201).json(result);
    } catch (error) {
        return sendMoneyError(res, error, 'Failed to add payment');
    }
});

// PATCH /api/patient-treatments/:id/clinical-status - Complete or Reopen an Ongoing Treatment Case (1A + Edge Case #1)
router.patch('/:id/clinical-status', requireAuth, requireRole('ADMIN', 'STAFF', 'DOCTOR'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { clinicalStatus } = req.body as { clinicalStatus?: string };

        if (clinicalStatus !== 'IN_PROGRESS' && clinicalStatus !== 'COMPLETED') {
            return res.status(400).json({
                error: 'clinicalStatus must be either IN_PROGRESS or COMPLETED.',
            });
        }

        const existing = await prisma.patientTreatment.findUnique({
            where: { id },
            include: {
                patient: { select: { id: true, primaryDoctorId: true } },
                appointments: { select: { id: true, doctorId: true } },
            },
        });

        if (!existing) {
            return res.status(404).json({ error: 'Treatment case not found.' });
        }

        if (req.user?.role === 'DOCTOR') {
            const docId = req.user.doctorId;
            if (!docId) {
                return res.status(403).json({ error: 'Forbidden: Active doctor profile required.' });
            }
            const hasPatientAccess =
                existing.patient.primaryDoctorId === docId ||
                existing.appointments.some((a) => a.doctorId === docId) ||
                Boolean(
                    await prisma.appointment.findFirst({
                        where: { patientId: existing.patientId, doctorId: docId },
                        select: { id: true },
                    })
                );
            if (!hasPatientAccess) {
                return res.status(403).json({ error: 'Forbidden: You can only update treatment cases for your own patients.' });
            }
        }

        const nextLegacyStatus =
            existing.financialStatus === 'FULLY_PAID'
                ? 'FULLY_PAID'
                : clinicalStatus === 'IN_PROGRESS'
                  ? 'ONGOING'
                  : 'COMPLETED';

        const updated = await prisma.patientTreatment.update({
            where: { id },
            data: {
                clinicalStatus,
                status: nextLegacyStatus,
            },
        });

        if (existing.clinicalStatus !== clinicalStatus) {
            await prisma.planChangeLog.create({
                data: {
                    patientTreatmentId: id,
                    changedByUserId: req.user?.id || null,
                    field: 'clinicalStatus',
                    oldValue: existing.clinicalStatus,
                    newValue: clinicalStatus,
                },
            });
        }

        if (req.user) {
            await logAudit({
                userId: req.user.id,
                role: req.user.role,
                action: clinicalStatus === 'COMPLETED' ? 'COMPLETE_TREATMENT_CASE' : 'REOPEN_TREATMENT_CASE',
                entity: 'PatientTreatment',
                entityId: id,
                oldValue: { clinicalStatus: existing.clinicalStatus },
                newValue: { clinicalStatus: updated.clinicalStatus },
                ipAddress: req.ip,
            });
        }

        return res.json({
            success: true,
            patientTreatment: req.user?.role === 'DOCTOR' ? withoutMoney(updated) : updated,
        });
    } catch (error) {
        console.error('Error updating treatment case clinical status:', error);
        return res.status(500).json({ error: 'Failed to update treatment case status.' });
    }
});

export default router;

