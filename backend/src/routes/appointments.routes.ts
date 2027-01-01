import { safeMessage } from '../lib/safeError';
import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { z } from 'zod';
import { logger } from '../lib/logger';
import { logAudit } from '../lib/audit';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { doctorCanAccessAppointment, doctorCanAccessPatient } from '../lib/doctorScope';
import { createCalendarEvent, updateCalendarEvent, deleteCalendarEvent } from '../lib/googleCalendar';
import { sendAppointmentConfirmationEmail, sendAppointmentRescheduleEmail } from '../lib/email';
import { normalizePhone } from '../lib/phone';
import { isSundayInKarachi, parseKarachiDateTime, getKarachiDayBoundaries, getKarachiTodayStr } from '../lib/timezone';
import { isPastStartTime } from '../lib/pastTime';
import { createAppointment } from '../lib/bookingService';
import {
    checkDoctorAvailability,
    getEligibleDoctorsForBooking,
    isDoctorOnLeave,
    isDoctorWorkingOnDate,
} from '../lib/doctorAvailability';
import {
    exceedsMaxBookingHorizon,
    hasBufferCollision,
    isOverlappingBreak,
    violatesAdvanceNotice,
} from '../lib/bookingRules';
import { generateRandomPatientPasswordHash } from '../lib/security';
import {
    getPrecautionsForTreatment,
    formatPrecautionsMessage,
    generateWhatsAppDeepLink,
} from '../lib/precautions';
import { ALL_TREATMENTS } from '../lib/treatmentsData';

async function resolveTreatment(treatmentId?: string, publicOnly = false) {
    if (!treatmentId) return null;
    const vis = publicOnly
        ? { isActive: true, showOnWeb: true, deletedAt: null }
        : { isActive: true, deletedAt: null };
    let treatment = await prisma.treatment.findFirst({
        where: { id: treatmentId, ...vis },
    });
    if (!treatment) {
        const mock = ALL_TREATMENTS.find((t) => t.id === treatmentId);
        if (mock) {
            treatment = await prisma.treatment.findFirst({
                where: { name: { equals: mock.name, mode: 'insensitive' }, ...vis },
            });
        }
    }
    return treatment;
}

import { withoutMoney } from '../lib/withoutMoney';
import { findOpenPlan } from '../lib/openPlan';
const router = Router();

function buildAppointmentSearchOr(rawQuery: string): any[] {
    const query = rawQuery.trim();
    const orConditions: any[] = [
        { id: { contains: query, mode: 'insensitive' } },
        { guestName: { contains: query, mode: 'insensitive' } },
        { guestPhone: { contains: query, mode: 'insensitive' } },
        { patient: { name: { contains: query, mode: 'insensitive' } } },
        { patient: { phone: { contains: query, mode: 'insensitive' } } },
        { treatment: { name: { contains: query, mode: 'insensitive' } } },
    ];

    const digitsOnly = query.replace(/\D/g, '');
    if (digitsOnly.length >= 4) {
        let localNumber = digitsOnly;
        if (localNumber.startsWith('92') && localNumber.length > 2) {
            localNumber = localNumber.slice(2);
        } else if (localNumber.startsWith('0') && localNumber.length > 1) {
            localNumber = localNumber.slice(1);
        }
        orConditions.push({ guestPhone: { contains: localNumber } });
        orConditions.push({ patient: { phone: { contains: localNumber } } });
    }

    const numericQuery = parseInt(query.replace(/^#/, ''), 10);
    if (!isNaN(numericQuery) && numericQuery > 0 && numericQuery <= 2147483647 && query.length <= 9) {
        orConditions.push({ patient: { patientCode: numericQuery } });
    }

    return orConditions;
}

// GET /api/appointments/availability
router.get('/availability', requireAuth, requireRole('ADMIN', 'STAFF', 'DOCTOR'), async (req: Request, res: Response) => {
    try {
        const { date, treatmentId, doctorId, excludeAppointmentId, durationMin } = req.query as {
            date?: string;
            treatmentId?: string;
            doctorId?: string;
            excludeAppointmentId?: string;
            durationMin?: string;
        };

        if (!date) {
            return res.status(400).json({ error: 'date is required' });
        }

        const settings = await prisma.systemSettings.findUnique({
            where: { id: 'settings' },
        });

        // 1. Check weekly working days
        const weeklyWorkingDays = settings?.weeklyWorkingDays
            ? settings.weeklyWorkingDays.split(',').map((d: string) => d.trim().toLowerCase())
            : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

        const targetDate = new Date(`${date}T12:00:00+05:00`);
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const targetDayName = dayNames[targetDate.getUTCDay()];

        if (!weeklyWorkingDays.includes(targetDayName)) {
            const capitalized = targetDayName.charAt(0).toUpperCase() + targetDayName.slice(1);
            return res.json({ slots: [], dayOff: true, reason: `${capitalized} is a weekly clinic off-day` });
        }

        // 2. Check active clinic holidays & special closures
        const { startOfDay, endOfDay } = getKarachiDayBoundaries(date);
        const holiday = await prisma.clinicHoliday.findFirst({
            where: {
                isActive: true,
                startDate: { lte: endOfDay },
                endDate: { gte: startOfDay },
            },
        });

        if (holiday) {
            return res.json({
                slots: [],
                dayOff: true,
                isHoliday: true,
                holidayTitle: holiday.title,
                reason: `The clinic is closed for ${holiday.title}`,
            });
        }

        const docCheck = await checkDoctorAvailability(date, doctorId);
        if (!docCheck.available) {
            return res.json({
                slots: [],
                dayOff: true,
                reason: docCheck.reason || 'Doctor is currently unavailable.',
            });
        }

        const maxHorizon = settings?.maxBookingDaysAhead ?? 60;
        if (exceedsMaxBookingHorizon(date, maxHorizon)) {
            return res.json({
                slots: [],
                dayOff: true,
                reason: `Advance booking window is ${maxHorizon} days.`,
            });
        }

        const isInternal = Boolean(req.user && ['ADMIN', 'STAFF', 'DOCTOR'].includes(req.user.role));
        const slotIncrement = settings?.slotDurationMin || 10;
        const parsedCustomDur = durationMin ? Number(durationMin) : NaN;
        const effectiveDuration =
            isInternal && Number.isFinite(parsedCustomDur) && parsedCustomDur >= 5 && parsedCustomDur <= 240
                ? Math.round(parsedCustomDur)
                : slotIncrement;

        let resolvedTreatmentId: string | undefined = undefined;
        if (treatmentId) {
            const publicOnly = !isInternal;
            const treatment = await resolveTreatment(treatmentId, publicOnly);
            if (!treatment) {
                return res.status(404).json({ error: 'Selected treatment is not available' });
            }
            resolvedTreatmentId = treatment.id;
        }

        const eligibleDoctors = (await getEligibleDoctorsForBooking(resolvedTreatmentId, doctorId)).filter(
            (doc) => isDoctorWorkingOnDate(doc.workingDays, date) && !isDoctorOnLeave(doc, date)
        );
        if (eligibleDoctors.length === 0) {
            return res.json({
                slots: [],
                dayOff: true,
                slotDurationMin: slotIncrement,
                effectiveDurationMin: effectiveDuration,
                reason: 'No doctors are available for this service on the selected date.',
            });
        }

        const eligibleIds = eligibleDoctors.map((d) => d.id);

        const whereClause: any = {
            startTime: { gte: startOfDay, lte: endOfDay },
            status: { notIn: ['CANCELLED'] },
            doctorId: { in: eligibleIds },
        };

        if (excludeAppointmentId) {
            whereClause.id = { not: excludeAppointmentId };
        }

        const existingAppointments = await prisma.appointment.findMany({
            where: whereClause,
            select: { startTime: true, endTime: true, doctorId: true },
        });

        const toMin = (hhmm: string) => {
            const [h, m] = hhmm.split(':').map(Number);
            return h * 60 + m;
        };

        const doctorWindows = eligibleDoctors.map((doc) => ({
            id: doc.id,
            startMin: toMin(doc.workStart || settings?.workDayStart || '12:00'),
            endMin: toMin(doc.workEnd || settings?.workDayEnd || '20:00'),
            breakStart: doc.breakStart ?? settings?.breakStart ?? null,
            breakEnd: doc.breakEnd ?? settings?.breakEnd ?? null,
            appts: existingAppointments.filter((a) => a.doctorId === doc.id),
        }));

        const workStartMin = Math.min(...doctorWindows.map((w) => w.startMin));
        const workEndMin = Math.max(...doctorWindows.map((w) => w.endMin));

        const slots = [];
        const now = new Date();
        const bufferMin = settings?.bufferMin ?? 0;
        const advanceNoticeMin = settings?.advanceNoticeMin ?? 0;

        for (let min = workStartMin; min < workEndMin; min += slotIncrement) {
            const slotH = Math.floor(min / 60);
            const slotM = min % 60;
            const slotEndMin = min + effectiveDuration;

            const timeStr = `${slotH.toString().padStart(2, '0')}:${slotM.toString().padStart(2, '0')}`;
            const slotStartTime = parseKarachiDateTime(date, timeStr);
            const slotEndTime = new Date(slotStartTime.getTime() + effectiveDuration * 60000);

            const withinAnyDoctorShift = doctorWindows.some(
                (w) =>
                    min >= w.startMin &&
                    slotEndMin <= w.endMin &&
                    !isOverlappingBreak(min, slotEndMin, w.breakStart, w.breakEnd)
            );
            if (!withinAnyDoctorShift) continue;

            const hasAnyFreeDoctor = doctorWindows.some(
                (w) =>
                    min >= w.startMin &&
                    slotEndMin <= w.endMin &&
                    !isOverlappingBreak(min, slotEndMin, w.breakStart, w.breakEnd) &&
                    !hasBufferCollision(slotStartTime, slotEndTime, w.appts, bufferMin)
            );

            const period = slotH >= 12 ? 'PM' : 'AM';
            const displayH = slotH === 0 ? 12 : slotH > 12 ? slotH - 12 : slotH;
            const label = `${displayH}:${slotM.toString().padStart(2, '0')} ${period}`;

            const endTimeH = Math.floor(slotEndMin / 60);
            const endTimeM = slotEndMin % 60;
            const endPeriod = endTimeH >= 12 ? 'PM' : 'AM';
            const endDisplayH = endTimeH === 0 ? 12 : endTimeH > 12 ? endTimeH - 12 : endTimeH;
            const endLabel = `${endDisplayH}:${endTimeM.toString().padStart(2, '0')} ${endPeriod}`;

            const isPast = slotStartTime.getTime() <= now.getTime();
            const tooSoon = !isInternal && violatesAdvanceNotice(slotStartTime, now, advanceNoticeMin);

            slots.push({
                value: timeStr,
                label,
                endLabel,
                available: hasAnyFreeDoctor && !isPast && !tooSoon,
            });
        }

        return res.json({
            slots,
            dayOff: false,
            slotDurationMin: slotIncrement,
            effectiveDurationMin: effectiveDuration,
        });
    } catch (error) {
        console.error('Availability check error:', error);
        return res.status(500).json({ error: 'Failed to check availability' });
    }
});

// GET /api/appointments/today
router.get('/today', requireAuth, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
    try {
        const { startOfDay: todayStart, endOfDay: todayEnd } = getKarachiDayBoundaries(getKarachiTodayStr());

        const appointments = await prisma.appointment.findMany({
            where: {
                startTime: { gte: todayStart, lte: todayEnd },
                status: { not: 'CANCELLED' },
            },
            include: {
                patient: {
                    select: {
                        id: true,
                        name: true,
                        phone: true,
                        patientCode: true,
                        gender: true,
                        dateOfBirth: true,
                        medicalAlerts: true,
                        appointments: {
                            where: { status: 'Not_Visited' },
                            select: { id: true },
                        },
                    },
                },
                doctor: {
                    select: { id: true, name: true, role: true, operatory: true },
                },
                treatment: {
                    select: { name: true, durationMin: true, price: true, isMultiSession: true, defaultSessions: true },
                },
                patientTreatment: {
                    select: {
                        id: true,
                        totalCost: true,
                        totalSessions: true,
                        clinicalStatus: true,
                        financialStatus: true,
                        payments: {
                            select: { amount: true, date: true, method: true },
                        },
                    },
                },
            },
            orderBy: { startTime: 'asc' },
        });

        const serialized = appointments.map((a) => ({
            id: a.id,
            startTime: a.startTime.toISOString(),
            endTime: a.endTime.toISOString(),
            status: a.status,
            amountPaid: a.amountPaid,
            price: a.price,
            discount: a.discount,
            bookedBy: a.bookedBy,
            notes: a.notes,
            patient: a.patient
                ? {
                    id: a.patient.id,
                    name: a.patient.name,
                    phone: a.patient.phone,
                    patientCode: a.patient.patientCode,
                    gender: a.patient.gender,
                    dateOfBirth: a.patient.dateOfBirth ? a.patient.dateOfBirth.toISOString() : null,
                    medicalAlerts: a.patient.medicalAlerts,
                    noShowCount: a.patient.appointments.length,
                }
                : null,
            doctor: a.doctor,
            treatment: a.treatment,
            patientTreatment: a.patientTreatment
                ? {
                    id: a.patientTreatment.id,
                    totalCost: a.patientTreatment.totalCost,
                    totalSessions: a.patientTreatment.totalSessions,
                    clinicalStatus: a.patientTreatment.clinicalStatus,
                    financialStatus: a.patientTreatment.financialStatus,
                    payments: a.patientTreatment.payments,
                }
                : null,
            sessionNumber: a.sessionNumber,
            sessionLabel: a.sessionLabel,
            plannedFee: a.plannedFee,
        }));

        return res.json({ appointments: serialized });
    } catch (error) {
        console.error('Fetch today appointments error:', error);
        return res.status(500).json({ error: 'Failed to fetch appointments' });
    }
});

// GET /api/appointments/search - Unified DB search for both Staff and Admin top search bar
router.get('/search', requireAuth, requireRole('ADMIN', 'STAFF', 'DOCTOR'), async (req: Request, res: Response) => {
    try {
        const query = ((req.query.q as string) || '').trim();
        if (query.length < 2) {
            return res.json({ patients: [], appointments: [] });
        }

        // A doctor finds only their own patients and visits, and gets no phone numbers
        const isDoctor = req.user!.role === 'DOCTOR';
        const doctorId = req.user!.doctorId;
        if (isDoctor && !doctorId) {
            return res.status(403).json({ error: 'No doctor profile is linked to this account.' });
        }

        const patientOr: any[] = [
            { name: { contains: query, mode: 'insensitive' } },
            { phone: { contains: query, mode: 'insensitive' } },
            { email: { contains: query, mode: 'insensitive' } },
        ];

        const digitsOnly = query.replace(/\D/g, '');
        if (digitsOnly.length >= 4) {
            let localNumber = digitsOnly;
            if (localNumber.startsWith('92') && localNumber.length > 2) {
                localNumber = localNumber.slice(2);
            } else if (localNumber.startsWith('0') && localNumber.length > 1) {
                localNumber = localNumber.slice(1);
            }
            patientOr.push({ phone: { contains: localNumber } });
        }

        const numericQuery = parseInt(query.replace(/^#/, ''), 10);
        if (!isNaN(numericQuery) && numericQuery > 0 && numericQuery <= 2147483647 && query.length <= 9) {
            patientOr.push({ patientCode: numericQuery });
        }

        const [patients, appointments] = await Promise.all([
            prisma.user.findMany({
                where: {
                    role: 'PATIENT',
                    OR: patientOr,
                    ...(isDoctor
                        ? {
                              deletedAt: null,
                              AND: [{ OR: [{ primaryDoctorId: doctorId }, { appointments: { some: { doctorId: doctorId! } } }] }],
                          }
                        : {}),
                },
                select: {
                    id: true,
                    name: true,
                    phone: true,
                    patientCode: true,
                },
                take: 5,
                orderBy: { createdAt: 'desc' },
            }),
            prisma.appointment.findMany({
                where: {
                    OR: buildAppointmentSearchOr(query),
                    ...(isDoctor ? { doctorId: doctorId! } : {}),
                },
                select: {
                    id: true,
                    startTime: true,
                    status: true,
                    guestName: true,
                    guestPhone: true,
                    patient: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            patientCode: true,
                        },
                    },
                    treatment: {
                        select: { name: true },
                    },
                },
                take: 6,
                orderBy: { startTime: 'desc' },
            }),
        ]);

        if (isDoctor) {
            return res.json({
                patients: patients.map((p) => ({ ...p, phone: null })),
                appointments: appointments.map((a) => ({
                    ...a,
                    guestPhone: null,
                    patient: a.patient ? { ...a.patient, phone: null } : null,
                })),
            });
        }

        return res.json({ patients, appointments });
    } catch (error) {
        logger.error({ err: error }, 'Unified appointment/patient search failed');
        return res.status(500).json({ error: 'Failed to search records' });
    }
});

// GET /api/appointments
router.get('/', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const { status, dateFrom, dateTo, search } = req.query as {
            status?: string;
            dateFrom?: string;
            dateTo?: string;
            search?: string;
        };

        const where: any = {};
        if (status) where.status = status;
        if (search && search.trim()) {
            where.OR = buildAppointmentSearchOr(search);
        }
        if (dateFrom || dateTo) {
            where.startTime = {};
            if (dateFrom) where.startTime.gte = getKarachiDayBoundaries(dateFrom).startOfDay;
            if (dateTo) where.startTime.lte = getKarachiDayBoundaries(dateTo).endOfDay;
        }

        const appointments = await prisma.appointment.findMany({
            where,
            include: {
                patient: { select: { id: true, name: true, email: true, phone: true } },
                treatment: { select: { id: true, name: true, price: true, durationMin: true } },
            },
            orderBy: { startTime: 'desc' },
        });

        return res.json({ appointments });
    } catch (error) {
        logger.error({ err: error }, 'Failed to fetch appointments');
        return res.status(500).json({ error: 'Failed to fetch appointments' });
    }
});

// POST /api/appointments/doctor-book - Doctor schedules a follow-up for their own patient under their own schedule
const doctorBookSchema = z.object({
    patientId: z.string().min(1, 'Patient ID is required'),
    treatmentId: z.string().min(1, 'Treatment ID is required'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
    time: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
    durationMin: z.coerce.number().int().min(5).max(240).optional(),
    isEmergency: z.boolean().optional(),
    patientTreatmentId: z.string().optional(),
    skipActivePlan: z.boolean().optional(),
    notes: z.string().max(1000).optional(),
});

router.post('/doctor-book', requireAuth, requireRole('DOCTOR'), async (req: Request, res: Response) => {
    try {
        const parsed = doctorBookSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                error: parsed.error.issues[0]?.message || 'Invalid booking details',
                details: parsed.error.format(),
            });
        }

        const doctor = await prisma.doctor.findUnique({
            where: { userId: req.user!.id },
            select: { id: true, name: true, isActive: true },
        });
        if (!doctor || !doctor.isActive) {
            return res.status(403).json({ error: 'Forbidden: Active doctor profile required.' });
        }

        const { patientId, treatmentId, date, time, durationMin, isEmergency, patientTreatmentId, skipActivePlan, notes } = parsed.data;

        // Enforce strict cross-doctor isolation: doctor may only schedule for their own patients
        const canAccess = await doctorCanAccessPatient(doctor.id, patientId);
        if (!canAccess) {
            await logAudit({
                userId: req.user!.id,
                role: 'DOCTOR',
                action: 'DOCTOR_BOOK_DENIED',
                entity: 'Appointment',
                entityId: patientId,
                details: { doctorId: doctor.id, patientId, reason: 'NOT_OWN_PATIENT' },
                ipAddress: req.ip,
            });
            return res.status(403).json({
                error: 'Forbidden: You can only schedule appointments for your own patients.',
            });
        }

        // Always lock doctorId to the authenticated doctor's own schedule
        const bookingResult = await createAppointment({
            patientId,
            treatmentId,
            doctorId: doctor.id,
            date,
            time,
            durationMin,
            isEmergency: Boolean(isEmergency),
            patientTreatmentId,
            skipActivePlan: Boolean(skipActivePlan),
            notes,
            bookedBy: 'WALK_IN',
        });

        if (!bookingResult.success) {
            return res.status(bookingResult.status || 400).json({
                error: bookingResult.error || 'Failed to schedule appointment',
                code: bookingResult.status === 409 ? 'DOUBLE_BOOKING' : undefined,
            });
        }

        await logAudit({
            userId: req.user!.id,
            role: 'DOCTOR',
            action: 'DOCTOR_BOOK_APPOINTMENT',
            entity: 'Appointment',
            entityId: bookingResult.appointment?.id || null,
            newValue: {
                doctorId: doctor.id,
                patientId,
                treatmentId,
                date,
                time,
                durationMin: durationMin ?? null,
                isEmergency: Boolean(isEmergency),
            },
            ipAddress: req.ip,
        });

        return res.status(201).json({
            success: true,
            appointment: withoutMoney(bookingResult.appointment),
            patientCode: bookingResult.patientCode,
            isMultiSession: bookingResult.isMultiSession,
            sessionNumber: bookingResult.sessionNumber,
            sessionLabel: bookingResult.sessionLabel,
            whatsappConfirmation: bookingResult.whatsappConfirmation,
            message: `Appointment scheduled under ${doctor.name}'s schedule!`,
        });
    } catch (error) {
        logger.error({ err: error }, 'Doctor self-scheduling failed');
        return res.status(500).json({ error: 'Failed to schedule appointment' });
    }
});

// GET /api/appointments/:id
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
    try {
        const userRole = req.user?.role;
        const isClinicStaff = userRole === 'ADMIN' || userRole === 'STAFF';
        const isDoctor = userRole === 'DOCTOR';
        const canViewClinical = isClinicStaff || isDoctor;

        const appointment = await prisma.appointment.findUnique({
            where: { id: req.params.id },
            include: {
                treatment: true,
                patient: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        phone: true,
                        patientCode: true,
                        gender: true,
                        dateOfBirth: true,
                        ...(canViewClinical ? { medicalAlerts: true } : {}),
                    },
                },
                ...(canViewClinical ? { clinicalNotes: { orderBy: { createdAt: 'desc' } } } : {}),
            },
        });
        if (!appointment) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        if (isDoctor) {
            if (!req.user?.doctorId || !(await doctorCanAccessAppointment(req.user.doctorId, appointment.id))) {
                return res.status(403).json({ error: 'Forbidden: You may only view your own appointments' });
            }
        } else if (!isClinicStaff && appointment.patientId !== req.user?.id) {
            return res.status(403).json({ error: 'Forbidden: You may only view your own appointments' });
        }

        return res.json({ appointment: isDoctor ? withoutMoney(appointment) : appointment });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to fetch appointment' });
    }
});

// PATCH /api/appointments/:id/status
router.patch('/:id/status', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { status, amountPaid, price, discount } = req.body;

        // Money is only ever written by checkout, invoicing and plan payments, which keep a ledger.
        if (amountPaid !== undefined || price !== undefined || discount !== undefined) {
            return res.status(400).json({ error: 'Status changes cannot set prices or payments. Use checkout or invoicing.' });
        }

        const validStatuses = ['SCHEDULED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'Not_Visited', 'RESCHEDULED'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
            });
        }

        const existingAppointment = await prisma.appointment.findUnique({
            where: { id },
            select: { status: true, patientId: true, startTime: true, endTime: true },
        });

        if (!existingAppointment) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        const allowedTransitions: Record<string, string[]> = {
            SCHEDULED: ['ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'Not_Visited', 'RESCHEDULED'],
            RESCHEDULED: ['ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'Not_Visited', 'RESCHEDULED'],
            CONFIRMED: ['ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'Not_Visited', 'RESCHEDULED'],
            ARRIVED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'Not_Visited', 'SCHEDULED'],
            IN_PROGRESS: ['COMPLETED', 'CANCELLED', 'Not_Visited'],
            COMPLETED: ['COMPLETED'],
            CANCELLED: ['SCHEDULED'],
            Not_Visited: ['SCHEDULED', 'RESCHEDULED'],
        };
        const allowed = allowedTransitions[existingAppointment.status] || [];
        if (status !== existingAppointment.status && !allowed.includes(status)) {
            return res.status(400).json({
                error: `Cannot transition appointment from ${existingAppointment.status} to ${status}`,
            });
        }

        const updateData: any = { status };

        if (status !== existingAppointment.status) {
            const { endOfDay } = getKarachiDayBoundaries(getKarachiTodayStr());
            if (['ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(status) && existingAppointment.startTime > endOfDay) {
                return res.status(400).json({
                    error: 'This visit is booked for a later day. Reschedule it to today first.',
                });
            }
            if (status === 'Not_Visited' && existingAppointment.startTime > new Date()) {
                return res.status(400).json({ error: 'A visit cannot be marked missed before its time.' });
            }
        }

        const appointment = await prisma.appointment.update({
            where: { id },
            data: updateData,
            include: {
                treatment: { select: { name: true, price: true } },
                patient: { select: { name: true } },
            },
        });

        if (status === 'Not_Visited' && existingAppointment.status !== 'Not_Visited') {
            await prisma.user.update({
                where: { id: existingAppointment.patientId },
                data: { noShowCount: { increment: 1 } } as any,
            });
        } else if (existingAppointment.status === 'Not_Visited' && status !== 'Not_Visited') {
            await prisma.user.update({
                where: { id: existingAppointment.patientId },
                data: { noShowCount: { decrement: 1 } } as any,
            });
        }

        if (appointment.googleEventId) {
            (async () => {
                try {
                    if (status === 'CANCELLED' || status === 'Not_Visited') {
                        await deleteCalendarEvent(appointment.googleEventId!);
                    } else if (status === 'COMPLETED') {
                        await updateCalendarEvent({
                            eventId: appointment.googleEventId!,
                            summary: `✅ ${appointment.treatment.name} — ${appointment.patient?.name || 'Patient'} (Completed)`,
                            description: `Treatment: ${appointment.treatment.name}\nStatus: COMPLETED\nAmount Paid Today: Rs. ${(appointment.amountPaid ?? 0).toLocaleString('en-PK')}`,
                            startTime: appointment.startTime,
                            endTime: appointment.endTime,
                            patientName: appointment.patient?.name || 'Patient',
                        });
                    }
                } catch (syncError) {
                    console.error('Google Calendar sync error:', syncError);
                }
            })();
        }

        if (req.user) {
            await logAudit({
                userId: req.user.id,
                role: req.user.role,
                action: status === 'CANCELLED' ? 'CANCEL_APPOINTMENT' : `APPOINTMENT_${status}`,
                entity: 'Appointment',
                entityId: id,
                oldValue: { status: existingAppointment.status },
                newValue: { status, amountPaid: appointment.amountPaid, discount: appointment.discount },
                details: {
                    previousStatus: existingAppointment.status,
                    newStatus: status,
                    amountPaid: appointment.amountPaid,
                    discount: appointment.discount,
                },
                ipAddress: req.ip,
            });
        }

        return res.json({
            success: true,
            appointment,
            message: `Appointment marked as ${status}`,
        });
    } catch (error) {
        console.error('Update appointment status error:', error);
        return res.status(500).json({ error: 'Failed to update status' });
    }
});

// PATCH /api/appointments/:id/reschedule
router.patch('/:id/reschedule', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { date, time, cancel, doctorId, durationMin, isEmergency } = req.body;

        const existingApt = await prisma.appointment.findUnique({
            where: { id },
            include: {
                treatment: { select: { id: true, name: true, durationMin: true } },
                patient: { select: { name: true, phone: true, email: true } },
            },
        });

        if (!existingApt) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        if (existingApt.status === 'COMPLETED') {
            return res.status(400).json({ error: 'This visit is finished and cannot be cancelled or moved.' });
        }

        if (cancel === true) {
            if (existingApt.status === 'Not_Visited') {
                return res.status(400).json({ error: 'A missed visit cannot be cancelled. Undo the missed mark first.' });
            }

            const updatedApt = await prisma.appointment.update({
                where: { id },
                data: { status: 'CANCELLED' },
                include: {
                    treatment: { select: { name: true } },
                    patient: { select: { name: true } },
                },
            });

            if (updatedApt.googleEventId) {
                deleteCalendarEvent(updatedApt.googleEventId).catch((err) =>
                    console.error('Calendar delete error:', err)
                );
            }

            if (req.user) {
                await logAudit({
                    userId: req.user.id,
                    action: 'CANCEL_APPOINTMENT',
                    entity: 'Appointment',
                    entityId: id,
                    details: { previousStatus: existingApt.status },
                    ipAddress: req.ip,
                });
            }

            return res.json({
                success: true,
                appointment: updatedApt,
                message: 'Appointment cancelled successfully',
            });
        }

        if (!date || !time) {
            return res.status(400).json({ error: 'Date and time are required for rescheduling' });
        }

        if (date < getKarachiTodayStr()) {
            return res.status(400).json({ error: 'Cannot reschedule to a past date' });
        }

        if (isSundayInKarachi(date)) {
            return res.status(400).json({
                error: 'Sunday is a clinic off day. Please select another date.',
            });
        }

        if (existingApt.status === 'CANCELLED') {
            return res.status(400).json({ error: 'Cannot reschedule a cancelled appointment' });
        }

        const anyDoctor = doctorId === 'any' && !isEmergency;
        let targetDoctorId = doctorId && doctorId !== 'any' ? String(doctorId) : existingApt.doctorId;

        const docCheck = await checkDoctorAvailability(date, anyDoctor ? 'any' : targetDoctorId);
        if (!docCheck.available) {
            return res.status(400).json({ error: docCheck.reason || 'Doctor is unavailable on this date' });
        }

        const emergencyOverride = Boolean(isEmergency);
        const newStartTime = parseKarachiDateTime(date, time);
        if (!emergencyOverride && isPastStartTime(newStartTime)) {
            return res.status(400).json({ error: 'That time has already passed. Pick a later time.' });
        }
        const existingDurationMin = Math.max(
            5,
            Math.round((existingApt.endTime.getTime() - existingApt.startTime.getTime()) / 60000)
        );
        const parsedRescheduleDur = durationMin !== undefined && durationMin !== null && durationMin !== '' ? Number(durationMin) : NaN;
        const resolvedDurationMin =
            Number.isFinite(parsedRescheduleDur) && parsedRescheduleDur >= 5 && parsedRescheduleDur <= 240
                ? Math.round(parsedRescheduleDur)
                : existingDurationMin;
        const newEndTime = new Date(newStartTime.getTime() + resolvedDurationMin * 60000);

        // Keep the current doctor if they are free, otherwise move to one who is
        if (anyDoctor) {
            const rules = await prisma.systemSettings.findUnique({ where: { id: 'settings' } });
            const toMinutes = (value: string) => {
                const [h, m] = value.split(':').map(Number);
                return h * 60 + m;
            };
            const startMin = toMinutes(time);
            const candidates = (await getEligibleDoctorsForBooking(existingApt.treatmentId))
                .filter((d) => isDoctorWorkingOnDate(d.workingDays, date) && !isDoctorOnLeave(d, date))
                .filter(
                    (d) =>
                        startMin >= toMinutes(d.workStart || rules?.workDayStart || '12:00') &&
                        startMin + resolvedDurationMin <= toMinutes(d.workEnd || rules?.workDayEnd || '20:00') &&
                        !isOverlappingBreak(
                            startMin,
                            startMin + resolvedDurationMin,
                            d.breakStart ?? rules?.breakStart,
                            d.breakEnd ?? rules?.breakEnd
                        )
                )
                .sort((x, y) => Number(y.id === existingApt.doctorId) - Number(x.id === existingApt.doctorId));
            const busy = await prisma.appointment.findMany({
                where: {
                    id: { not: id },
                    doctorId: { in: candidates.map((d) => d.id) },
                    status: { notIn: ['CANCELLED'] },
                    startTime: { lt: newEndTime },
                    endTime: { gt: newStartTime },
                },
                select: { doctorId: true },
            });
            const free = candidates.find((d) => !busy.some((b) => b.doctorId === d.id));
            if (!free) {
                return res.status(409).json({ error: 'No doctor is free at that time. Please select another time.', code: 'DOUBLE_BOOKING' });
            }
            targetDoctorId = free.id;
        }

        if (!emergencyOverride) {
            const conflict = await prisma.appointment.findFirst({
                where: {
                    id: { not: id },
                    ...(targetDoctorId ? { doctorId: targetDoctorId } : {}),
                    status: { notIn: ['CANCELLED'] },
                    AND: [
                        { startTime: { lt: newEndTime } },
                        { endTime: { gt: newStartTime } },
                    ],
                },
            });

            if (conflict) {
                return res.status(409).json({
                    error: 'This time slot overlaps an existing appointment for this doctor. Please select another time or enable Emergency Override.',
                    code: 'DOUBLE_BOOKING',
                });
            }
        }

        const updatedApt = await prisma.appointment.update({
            where: { id },
            data: {
                startTime: newStartTime,
                endTime: newEndTime,
                status: 'RESCHEDULED',
                isEmergency: emergencyOverride ? true : existingApt.isEmergency,
                ...(targetDoctorId ? { doctorId: targetDoctorId } : {}),
            },
            include: {
                treatment: { select: { name: true, durationMin: true } },
                patient: { select: { name: true, phone: true, email: true } },
            },
        });

        // Google Calendar sync
        (async () => {
            try {
                if (updatedApt.googleEventId) {
                    await updateCalendarEvent({
                        eventId: updatedApt.googleEventId,
                        summary: `${updatedApt.treatment.name} — ${updatedApt.patient.name} (Rescheduled)`,
                        description: `Treatment: ${updatedApt.treatment.name}\nDuration: ${resolvedDurationMin} min\nStatus: RESCHEDULED`,
                        startTime: newStartTime,
                        endTime: newEndTime,
                        patientName: updatedApt.patient.name || 'Patient',
                    });
                } else {
                    const newEventId = await createCalendarEvent({
                        summary: `${updatedApt.treatment.name} — ${updatedApt.patient.name} (Rescheduled)`,
                        description: `Treatment: ${updatedApt.treatment.name}\nDuration: ${resolvedDurationMin} min\nStatus: RESCHEDULED`,
                        startTime: newStartTime,
                        endTime: newEndTime,
                        patientName: updatedApt.patient.name || 'Patient',
                    });
                    if (newEventId) {
                        await prisma.appointment.update({
                            where: { id: updatedApt.id },
                            data: { googleEventId: newEventId },
                        });
                    }
                }
            } catch (syncError) {
                console.error('Google Calendar sync error:', syncError);
            }
        })();

        const emailToNotify = updatedApt.patient.email;
        if (emailToNotify) {
            const formattedDate = newStartTime.toLocaleDateString('en-US', {
                timeZone: 'Asia/Karachi',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
            });
            const formattedTime = newStartTime.toLocaleTimeString('en-US', {
                timeZone: 'Asia/Karachi',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true,
            });

            sendAppointmentRescheduleEmail(
                emailToNotify,
                updatedApt.patient.name,
                updatedApt.treatment.name,
                formattedDate,
                formattedTime
            ).catch((err) => console.error('Failed to send reschedule email:', err));
        }

        if (req.user) {
            await logAudit({
                userId: req.user.id,
                role: req.user.role,
                action: 'RESCHEDULE_APPOINTMENT',
                entity: 'Appointment',
                entityId: id,
                oldValue: {
                    startTime: existingApt.startTime.toISOString(),
                    endTime: existingApt.endTime.toISOString(),
                    doctorId: existingApt.doctorId,
                },
                newValue: {
                    startTime: newStartTime.toISOString(),
                    endTime: newEndTime.toISOString(),
                    durationMin: resolvedDurationMin,
                    isEmergency: emergencyOverride,
                    doctorId: targetDoctorId,
                },
                details: {
                    previousStartTime: existingApt.startTime.toISOString(),
                    newStartTime: newStartTime.toISOString(),
                    previousDoctorId: existingApt.doctorId,
                    newDoctorId: targetDoctorId,
                },
                ipAddress: req.ip,
            });
        }

        return res.json({
            success: true,
            appointment: updatedApt,
            message: `Appointment rescheduled to ${newStartTime.toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi' })} at ${newStartTime.toLocaleTimeString('en-US', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit' })}`,
        });
    } catch (error: any) {
        const isOverlapExclusion =
            error?.code === '23P01' ||
            error?.meta?.code === '23P01' ||
            String(safeMessage(error, '')).includes('Appointment_no_overlap_active');
        if (isOverlapExclusion) {
            return res.status(409).json({
                error: 'This time slot is already booked. Please choose another time.',
            });
        }
        console.error('Reschedule appointment error:', error);
        return res.status(500).json({
            error: safeMessage(error, 'Failed to process appointment update'),
        });
    }
});

// PATCH /api/appointments/:id/duration - lengthen or shorten a booked visit without moving its start
const durationSchema = z.object({
    durationMin: z.coerce.number().int().min(5).max(240),
    isEmergency: z.boolean().optional(),
});

router.patch('/:id/duration', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    const overlapMessage = 'The longer visit runs into another booking for this doctor.';
    try {
        const parsed = durationSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: 'Enter a length between 5 and 240 minutes.' });
        }
        const { durationMin, isEmergency } = parsed.data;

        const existing = await prisma.appointment.findUnique({
            where: { id: req.params.id },
            include: { treatment: { select: { name: true } }, patient: { select: { name: true } } },
        });
        if (!existing) {
            return res.status(404).json({ error: 'Appointment not found' });
        }
        if (['CANCELLED', 'COMPLETED', 'Not_Visited'].includes(existing.status)) {
            return res.status(400).json({ error: 'Only an upcoming or ongoing visit can change length.' });
        }

        const endTime = new Date(existing.startTime.getTime() + durationMin * 60000);

        // Shortening never creates a new clash
        if (!isEmergency && existing.doctorId && endTime > existing.endTime) {
            const clashes = await prisma.appointment.findMany({
                where: {
                    id: { not: existing.id },
                    doctorId: existing.doctorId,
                    status: { not: 'CANCELLED' },
                    startTime: { lt: endTime },
                    endTime: { gt: existing.startTime },
                },
                orderBy: { startTime: 'asc' },
                select: { startTime: true, patient: { select: { name: true } } },
            });
            if (clashes.length > 0) {
                return res.status(409).json({
                    error: overlapMessage,
                    code: 'DOUBLE_BOOKING',
                    clashes: clashes.map((c) => ({ startTime: c.startTime, patientName: c.patient?.name || 'Patient' })),
                });
            }
        }

        const updated = await prisma.appointment.update({
            where: { id: existing.id },
            // The database refuses overlaps unless the visit is marked as an override
            data: { endTime, ...(isEmergency ? { isEmergency: true } : {}) },
        });

        if (updated.googleEventId) {
            updateCalendarEvent({
                eventId: updated.googleEventId,
                summary: `${existing.treatment.name} — ${existing.patient.name}`,
                description: `Treatment: ${existing.treatment.name}\nDuration: ${durationMin} min`,
                startTime: updated.startTime,
                endTime,
                patientName: existing.patient.name || 'Patient',
            }).catch((err) => console.error('Google Calendar sync error:', err));
        }

        await logAudit({
            userId: req.user!.id,
            role: req.user!.role,
            action: 'CHANGE_APPOINTMENT_LENGTH',
            entity: 'Appointment',
            entityId: existing.id,
            oldValue: { endTime: existing.endTime.toISOString() },
            newValue: { endTime: endTime.toISOString(), durationMin, isEmergency: updated.isEmergency },
            ipAddress: req.ip,
        });

        return res.json({ success: true, appointment: updated });
    } catch (error: any) {
        if (String(safeMessage(error, '')).includes('Appointment_no_overlap') || error?.meta?.code === '23P01') {
            return res.status(409).json({ error: overlapMessage, code: 'DOUBLE_BOOKING' });
        }
        logger.error({ err: error }, 'Failed to change appointment length');
        return res.status(500).json({ error: 'Failed to change the visit length' });
    }
});

// GET /api/appointments/:id/notes
router.get('/:id/notes', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const notes = await prisma.clinicalNote.findMany({
            where: { appointmentId: req.params.id },
            orderBy: { createdAt: 'desc' },
        });
        return res.json({ notes });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to fetch notes' });
    }
});

// POST /api/appointments/:id/notes
router.post('/:id/notes', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { noteId, diagnosis, treatmentDone, prescription, remarks, odontogramData, caseOutcome } = req.body;

        if (!treatmentDone?.trim()) {
            return res.status(400).json({ error: 'Treatment done is required' });
        }

        const appointment = await prisma.appointment.findUnique({
            where: { id },
            include: {
                treatment: { select: { price: true } },
                payments: { select: { id: true } },
                patientTreatment: true,
            },
        });

        if (!appointment) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        const notePayload = {
            diagnosis: diagnosis?.trim() || null,
            treatmentDone: treatmentDone.trim(),
            prescription: prescription?.trim() || null,
            remarks: remarks?.trim() || null,
            ...(odontogramData !== undefined ? { odontogramData: odontogramData || undefined } : {}),
        };

        let note;
        if (noteId) {
            const existingNote = await prisma.clinicalNote.findFirst({
                where: { id: String(noteId), appointmentId: id },
                select: { id: true },
            });
            if (existingNote) {
                note = await prisma.clinicalNote.update({
                    where: { id: existingNote.id },
                    data: notePayload,
                });
            } else {
                note = await prisma.clinicalNote.create({
                    data: { appointmentId: id, ...notePayload },
                });
            }
        } else {
            note = await prisma.clinicalNote.create({
                data: { appointmentId: id, ...notePayload },
            });
        }

        if (caseOutcome === 'ONGOING' || caseOutcome === 'COMPLETED') {
            if (caseOutcome === 'ONGOING') {
                let plan = appointment.patientTreatment;
                if (!plan) {
                    plan = await findOpenPlan(prisma, appointment.patientId, appointment.treatmentId);
                }
                if (plan) {
                    const activeCount = await prisma.appointment.count({
                        where: {
                            patientTreatmentId: plan.id,
                            status: { notIn: ['CANCELLED', 'Not_Visited'] },
                        },
                    });
                    const alreadyLinked = appointment.patientTreatmentId === plan.id;
                    const visitNum = alreadyLinked
                        ? appointment.sessionNumber || Math.max(1, activeCount)
                        : activeCount + 1;
                    await prisma.patientTreatment.update({
                        where: { id: plan.id },
                        data: {
                            clinicalStatus: 'IN_PROGRESS',
                            totalSessions: Math.max(plan.totalSessions, visitNum),
                            status: plan.financialStatus === 'FULLY_PAID' ? 'FULLY_PAID' : 'ONGOING',
                        },
                    });
                    const keepPrice = appointment.payments.length > 0 || (appointment.amountPaid || 0) > 0;
                    await prisma.appointment.update({
                        where: { id },
                        data: {
                            patientTreatmentId: plan.id,
                            sessionNumber: visitNum,
                            sessionLabel:
                                !appointment.sessionLabel || appointment.sessionLabel === 'Single Visit'
                                    ? `Visit #${visitNum}`
                                    : appointment.sessionLabel,
                            ...(alreadyLinked ? {} : { price: keepPrice ? appointment.price : 0 }),
                        },
                    });
                } else {
                    const baseCost = appointment.price > 0 ? appointment.price : appointment.treatment.price;
                    const paid = appointment.amountPaid || 0;
                    const isPaid = paid >= baseCost && baseCost > 0;
                    const createdPlan = await prisma.patientTreatment.create({
                        data: {
                            patientId: appointment.patientId,
                            treatmentId: appointment.treatmentId,
                            totalCost: baseCost,
                            totalSessions: 1,
                            clinicalStatus: 'IN_PROGRESS',
                            financialStatus: isPaid ? 'FULLY_PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID',
                            status: isPaid ? 'FULLY_PAID' : 'ONGOING',
                            startDate: appointment.startTime,
                        },
                    });
                    const keepPrice = appointment.payments.length > 0 || paid > 0;
                    await prisma.appointment.update({
                        where: { id },
                        data: {
                            patientTreatmentId: createdPlan.id,
                            sessionNumber: 1,
                            sessionLabel: 'Visit #1',
                            price: keepPrice ? appointment.price : 0,
                        },
                    });
                }
            } else if (appointment.patientTreatment && appointment.patientTreatment.clinicalStatus !== 'COMPLETED') {
                await prisma.patientTreatment.update({
                    where: { id: appointment.patientTreatment.id },
                    data: {
                        clinicalStatus: 'COMPLETED',
                        status:
                            appointment.patientTreatment.financialStatus === 'FULLY_PAID'
                                ? 'FULLY_PAID'
                                : 'COMPLETED',
                    },
                });
            }
        }

        return res.status(noteId ? 200 : 201).json({ success: true, note });
    } catch (error) {
        console.error('Create clinical note error:', error);
        return res.status(500).json({ error: 'Failed to create note' });
    }
});

// DELETE /api/appointments/:id/notes/:noteId
router.delete('/:id/notes/:noteId', requireAuth, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
        const { id, noteId } = req.params;
        const existing = await prisma.clinicalNote.findFirst({
            where: { id: noteId, appointmentId: id },
        });
        if (!existing) {
            return res.status(404).json({ error: 'Clinical note not found for this appointment' });
        }

        await prisma.clinicalNote.delete({ where: { id: existing.id } });

        await logAudit({
            userId: req.user!.id,
            role: req.user!.role,
            action: 'DELETE_CLINICAL_NOTE',
            entity: 'ClinicalNote',
            entityId: existing.id,
            details: {
                appointmentId: id,
                diagnosis: existing.diagnosis,
                treatmentDone: existing.treatmentDone,
                prescription: existing.prescription,
                remarks: existing.remarks,
            },
            ipAddress: req.ip,
        });

        return res.json({ success: true });
    } catch (error) {
        console.error('Delete clinical note error:', error);
        return res.status(500).json({ error: 'Failed to delete clinical note' });
    }
});

// GET /api/appointments/:id/send-precautions
router.get('/:id/send-precautions', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const appointment = await prisma.appointment.findUnique({
            where: { id: req.params.id },
            include: {
                patient: { select: { id: true, name: true, phone: true } },
                treatment: { select: { id: true, name: true, instructions: true } },
            },
        });

        if (!appointment) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        const patientName = appointment.patient?.name || appointment.guestName || 'Valued Patient';
        const patientPhone = appointment.patient?.phone || appointment.guestPhone;

        if (!patientPhone) {
            return res.status(400).json({ error: 'No WhatsApp/phone number recorded for this patient' });
        }

        const precautionsList = getPrecautionsForTreatment(
            appointment.treatment.name,
            appointment.treatment.instructions
        );

        const message = formatPrecautionsMessage({
            patientName,
            treatmentName: appointment.treatment.name,
            precautions: precautionsList,
            doctorName: 'Attending Dentist',
        });

        const whatsappUrl = generateWhatsAppDeepLink(patientPhone, message);

        return res.json({
            success: true,
            patientName,
            patientPhone,
            treatmentName: appointment.treatment.name,
            precautions: precautionsList,
            message,
            whatsappUrl,
        });
    } catch (error) {
        console.error('Failed to load precautions preview:', error);
        return res.status(500).json({ error: 'Failed to load precautions preview' });
    }
});

// POST /api/appointments/:id/send-precautions
router.post('/:id/send-precautions', requireAuth, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
        const appointment = await prisma.appointment.findUnique({
            where: { id: req.params.id },
            include: {
                patient: { select: { id: true, name: true, phone: true } },
                treatment: { select: { id: true, name: true, instructions: true } },
            },
        });

        if (!appointment) {
            return res.status(404).json({ error: 'Appointment not found' });
        }

        const patientName = appointment.patient?.name || appointment.guestName || 'Valued Patient';
        const patientPhone = appointment.patient?.phone || appointment.guestPhone;

        if (!patientPhone) {
            return res.status(400).json({ error: 'No phone number found' });
        }

        const precautionsList = getPrecautionsForTreatment(
            appointment.treatment.name,
            appointment.treatment.instructions
        );

        const message = formatPrecautionsMessage({
            patientName,
            treatmentName: appointment.treatment.name,
            precautions: precautionsList,
            doctorName: 'Attending Dentist',
        });

        const whatsappUrl = generateWhatsAppDeepLink(patientPhone, message);

        return res.json({
            success: true,
            whatsappUrl,
            message,
            patientPhone,
        });
    } catch (error) {
        console.error('Failed to send precautions:', error);
        return res.status(500).json({ error: 'Failed to dispatch precautions' });
    }
});

export default router;
