import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { createCalendarEvent, syncUpcomingAppointmentsToGoogleCalendar } from '../lib/googleCalendar';
import { z } from 'zod';
import { logger } from '../lib/logger';
import { generatePatientCode } from '../lib/patientCode';
import { sendAppointmentConfirmationEmail } from '../lib/email';
import { normalizePhone } from '../lib/phone';
import { isSundayInKarachi, parseKarachiDateTime, getKarachiDayBoundaries, getKarachiTodayStr } from "../lib/timezone";
import { generateRandomPatientPasswordHash } from '../lib/security';
import { createAppointment } from '../lib/bookingService';

const router = Router();

const walkInSchema = z.object({
    patientId: z.string().optional(),
    phone: z.string().min(10, 'Phone number must be at least 10 digits').optional(),
    cnic: z.string().optional().default('').refine((v) => !v || v.replace(/\D/g, '').length === 13, 'CNIC must be 13 digits'),
    fullName: z.string().optional(),
    age: z.number().int().min(1).max(150).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
    durationMin: z.coerce.number().int().min(5).max(240).optional(),
    treatmentId: z.string().min(1, 'Treatment is required'),
    patientTreatmentId: z.string().optional(),
    skipActivePlan: z.boolean().optional(),
    notes: z.string().optional(),
    medicalAlerts: z.string().max(1000).optional(),
    doctorId: z.string().optional(),
    isEmergency: z.boolean().optional(),
    plannedFee: z.number().int().min(0).optional(),
}).superRefine((data, ctx) => {
    if (!data.patientId) {
        if (!data.phone) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Phone is required for new patients', path: ['phone'] });
        if (!data.fullName) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Name is required for new patients', path: ['fullName'] });
        if (!data.age) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Age is required for new patients', path: ['age'] });
    }
});

// GET /api/admin/dashboard - Executive practice telemetry
router.get('/dashboard', requireAuth, requireRole('ADMIN'), async (_req: Request, res: Response) => {
    try {
        const now = new Date();
        const today = getKarachiTodayStr();
        const todayStart = getKarachiDayBoundaries(today).startOfDay;
        const todayEnd = new Date(todayStart.getTime() + 86400000);
        const monthStart = getKarachiDayBoundaries(`${today.slice(0, 7)}-01`).startOfDay;

        const [
            totalPatients,
            totalAppointments,
            appointmentsToday,
            completedAppointments,
            cancelledAppointments,
            upcomingAppointments,
            allPaymentsAgg,
            allRefundsAgg,
            projectedPlansAgg,
            projectedStandaloneAgg,
            monthlyPaymentsAgg,
            monthlyRefundsAgg,
            todayAppts,
            recentAppointments,
        ] = await Promise.all([
            prisma.user.count({ where: { role: 'PATIENT', deletedAt: null } }),
            prisma.appointment.count(),
            prisma.appointment.count({
                where: {
                    startTime: { gte: todayStart, lt: todayEnd },
                    status: { not: 'CANCELLED' },
                },
            }),
            prisma.appointment.count({ where: { status: 'COMPLETED' } }),
            prisma.appointment.count({ where: { status: 'CANCELLED' } }),
            prisma.appointment.count({
                where: { startTime: { gte: now }, status: 'SCHEDULED' },
            }),
            prisma.payment.aggregate({
                _sum: { amount: true },
                where: { type: 'PAYMENT' },
            }),
            prisma.payment.aggregate({
                _sum: { amount: true },
                where: { type: 'REFUND' },
            }),
            prisma.patientTreatment.aggregate({
                _sum: { totalCost: true },
            }),
            prisma.appointment.aggregate({
                _sum: { price: true },
                where: { patientTreatmentId: null, status: { in: ['SCHEDULED', 'COMPLETED'] } },
            }),
            prisma.payment.aggregate({
                _sum: { amount: true },
                where: { type: 'PAYMENT', date: { gte: monthStart } },
            }),
            prisma.payment.aggregate({
                _sum: { amount: true },
                where: { type: 'REFUND', date: { gte: monthStart } },
            }),
            prisma.appointment.findMany({
                where: {
                    startTime: { gte: todayStart, lt: todayEnd },
                    status: { not: 'CANCELLED' },
                },
                include: {
                    patient: { select: { name: true, phone: true, medicalAlerts: true } },
                    treatment: { select: { name: true, durationMin: true, price: true } },
                },
                orderBy: { startTime: 'asc' },
            }),
            prisma.appointment.findMany({
                take: 8,
                orderBy: { startTime: 'desc' },
                include: {
                    patient: { select: { name: true, phone: true } },
                    treatment: { select: { name: true, price: true, category: true } },
                },
            }),
        ]);

        return res.json({
            totalPatients,
            totalAppointments,
            appointmentsToday,
            completedAppointments,
            cancelledAppointments,
            upcomingAppointments,
            realizedRevenue: (allPaymentsAgg._sum.amount || 0) - (allRefundsAgg._sum.amount || 0),
            projectedRevenue: (projectedPlansAgg._sum.totalCost || 0) + (projectedStandaloneAgg._sum.price || 0),
            monthRevenue: (monthlyPaymentsAgg._sum.amount || 0) - (monthlyRefundsAgg._sum.amount || 0),
            todayAppointments: todayAppts,
            recentAppointments,
        });
    } catch (error) {
        console.error('Admin dashboard telemetry error:', error);
        return res.status(500).json({ error: 'Failed to fetch admin dashboard telemetry' });
    }
});

// GET /api/admin/search - Global admin search
router.get('/search', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const query = (req.query.q as string)?.trim();
        if (!query || query.length < 2) {
            return res.json({ results: [] });
        }

        const [users, appointments] = await Promise.all([
            prisma.user.findMany({
                where: {
                    deletedAt: null,
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { email: { contains: query, mode: 'insensitive' } },
                    ],
                },
                select: { id: true, name: true, email: true, role: true },
                take: 5,
            }),
            prisma.appointment.findMany({
                where: {
                    OR: [
                        { patient: { name: { contains: query, mode: 'insensitive' } } },
                        { id: { contains: query, mode: 'insensitive' } },
                    ],
                },
                include: {
                    patient: { select: { name: true } },
                    treatment: { select: { name: true } },
                },
                take: 5,
                orderBy: { startTime: 'desc' },
            }),
        ]);

        const results = [
            ...users.map((u) => ({
                id: u.id,
                title: u.name || u.email,
                subtitle: `${u.role} • ${u.email}`,
                type: 'user',
                url: `/admin/${u.role === 'PATIENT' ? 'patients' : 'staff'}`,
            })),
            ...appointments.map((a) => ({
                id: a.id,
                title: `Apt: ${a.patient?.name || 'Unknown'}`,
                subtitle: `${a.treatment.name} • ${new Date(a.startTime).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi' })}`,
                type: 'appointment',
                url: `/admin/appointments`,
            })),
        ];

        return res.json({ results });
    } catch (error) {
        console.error('Search error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

// GET /api/admin/walk-in/search - Walk-in patient search
router.get('/walk-in/search', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const query = (req.query.q as string)?.trim() || '';
        const channel = (req.query.channel as string)?.trim() || '';
        const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
        const limit = 8;
        const skip = (page - 1) * limit;

        const where: any = { role: 'PATIENT', deletedAt: null };

        if (channel && channel !== 'ALL') {
            where.appointments = {
                some: { bookedBy: channel },
            };
        }

        if (query.length >= 2) {
            const conditions: any[] = [
                { name: { contains: query, mode: 'insensitive' } },
                { phone: { contains: query, mode: 'insensitive' } },
                { email: { contains: query, mode: 'insensitive' } },
            ];

            if (query.replace(/\D/g, '').length === 13) {
                conditions.push({ cnic: query.replace(/\D/g, '') });
            }

            // Normalize phone query: if user entered digits e.g. 03xx or +92xx, also search by bare local digits
            const digitsOnly = query.replace(/\D/g, '');
            if (digitsOnly.length >= 4) {
                let localNumber = digitsOnly;
                if (localNumber.startsWith('92') && localNumber.length > 2) {
                    localNumber = localNumber.slice(2);
                } else if (localNumber.startsWith('0') && localNumber.length > 1) {
                    localNumber = localNumber.slice(1);
                }
                conditions.push({ phone: { contains: localNumber } });
                conditions.push({ phone: { contains: digitsOnly } });
            }

            const numericQuery = parseInt(query, 10);
            if (!isNaN(numericQuery) && numericQuery > 0 && numericQuery <= 2147483647 && query.length <= 8) {
                conditions.push({ patientCode: numericQuery });
            }
            where.OR = conditions;
        }

        const [patients, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: {
                    id: true,
                    name: true,
                    phone: true,
                    email: true,
                    patientCode: true,
                    medicalAlerts: true,
                    createdAt: true,
                    _count: {
                        select: { appointments: true },
                    },
                    appointments: {
                        select: {
                            id: true,
                            startTime: true,
                            status: true,
                            bookedBy: true,
                            treatment: { select: { name: true } },
                        },
                        orderBy: { startTime: 'desc' },
                        take: 3,
                    },
                    patientTreatments: {
                        where: { clinicalStatus: 'IN_PROGRESS' },
                        select: {
                            id: true,
                            treatment: { select: { name: true } },
                            totalSessions: true,
                            appointments: {
                                where: { status: { notIn: ['CANCELLED', 'Not_Visited'] } },
                                select: { id: true },
                            },
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            prisma.user.count({ where }),
        ]);

        return res.json({
            patients,
            total,
            page,
            totalPages: Math.ceil(total / limit),
        });
    } catch (error) {
        console.error('Walk-in patient search error:', error);
        return res.status(500).json({ error: 'Failed to search patients' });
    }
});

// POST /api/admin/walk-in - Book walk-in appointment
router.post('/walk-in', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    let body = req.body;
    try {
        const validationResult = walkInSchema.safeParse(body);
        if (!validationResult.success) {
            return res.status(400).json({
                error: 'Validation failed',
                details: validationResult.error.format(),
            });
        }

        const { patientId, phone, cnic, fullName, age, date, time, durationMin, treatmentId, patientTreatmentId, skipActivePlan, notes, medicalAlerts, doctorId, isEmergency, plannedFee } = validationResult.data;

        const bookingResult = await createAppointment({
            patientId,
            patientName: fullName,
            phone,
            age,
            cnic,
            medicalAlerts,
            treatmentId,
            doctorId,
            plannedFee,
            date,
            time,
            durationMin,
            bookedBy: 'WALK_IN',
            patientTreatmentId,
            skipActivePlan,
            notes,
            isEmergency: Boolean(isEmergency),
        });

        if (!bookingResult.success) {
            return res.status(bookingResult.status || 400).json({
                error: bookingResult.error || 'Failed to book walk-in appointment',
                code: bookingResult.status === 409 ? 'DOUBLE_BOOKING' : undefined,
            });
        }

        return res.status(201).json({
            success: true,
            appointment: bookingResult.appointment,
            patientCode: bookingResult.patientCode,
            sharedPhoneWith: bookingResult.sharedPhoneWith,
            isMultiSession: bookingResult.isMultiSession,
            sessionNumber: bookingResult.sessionNumber,
            sessionLabel: bookingResult.sessionLabel,
            whatsappConfirmation: bookingResult.whatsappConfirmation,
            message: 'Walk-in appointment booked successfully!',
        });
    } catch (error) {
        logger.error({ err: error, body }, 'Failed to book walk-in appointment');
        return res.status(500).json({ error: 'Failed to book walk-in appointment' });
    }
});

// POST /api/admin/sync-calendar - Force sync upcoming appointments to Google Calendar
router.post('/sync-calendar', requireAuth, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
    try {
        const result = await syncUpcomingAppointmentsToGoogleCalendar();
        return res.json({
            success: true,
            message: `Synced ${result.synced} appointment(s) to Google Calendar.`,
            ...result,
        });
    } catch (error) {
        logger.error({ err: error }, 'Failed to manual sync to Google Calendar');
        return res.status(500).json({ error: 'Failed to sync Google Calendar' });
    }
});

export default router;

