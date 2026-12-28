import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { botAuthMiddleware } from '../lib/auth-bot';
import { createAppointment } from '../lib/bookingService';
import {
    checkDoctorAvailability,
    getEligibleDoctorsForBooking,
    isDoctorOnLeave,
    isDoctorWorkingOnDate,
} from '../lib/doctorAvailability';
import {
    exceedsMaxBookingHorizon,
    isOverlappingBreak,
    violatesAdvanceNotice,
    violatesCancellationCutoff,
} from '../lib/bookingRules';
import { deleteCalendarEvent, updateCalendarEvent } from '../lib/googleCalendar';
import { normalizePhone } from '../lib/phone';
import { formatTime, formatDate } from '../lib/utils';
import {
    isSundayInKarachi,
    parseKarachiDateTime,
    getKarachiDayBoundaries,
    getKarachiTodayStr,
} from '../lib/timezone';

const router = Router();

// Apply timing-safe bot authorization to all bot endpoints
router.use(botAuthMiddleware);

/**
 * Normalizes 12-hour ("2:30 PM", "4 PM") or 24-hour ("14:30", "9:00") time strings to strict "HH:MM".
 * Returns null if the string cannot be parsed.
 */
export function normalizeBotTime(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
    if (match24) {
        const h = Number(match24[1]);
        const m = Number(match24[2]);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
            return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
        }
        return null;
    }
    const match12 = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
    if (match12) {
        let h = Number(match12[1]);
        const m = match12[2] ? Number(match12[2]) : 0;
        const period = match12[3].toUpperCase();
        if (h < 1 || h > 12 || m < 0 || m > 59) return null;
        if (period === 'AM') {
            h = h === 12 ? 0 : h;
        } else {
            h = h === 12 ? 12 : h + 12;
        }
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return null;
}

// GET /api/bot/doctors - List all currently active doctors for AI bot doctor selection
router.get('/doctors', async (_req: Request, res: Response) => {
    try {
        const doctors = await prisma.doctor.findMany({
            where: { isActive: true },
            orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }],
            select: {
                id: true,
                name: true,
                role: true,
                specialty: true,
                workingDays: true,
                workStart: true,
                workEnd: true,
                breakStart: true,
                breakEnd: true,
                isLead: true,
                assignedServices: {
                    select: {
                        treatment: { select: { name: true } },
                    },
                },
            },
        });

        return res.json({
            count: doctors.length,
            doctors: doctors.map((d) => ({
                id: d.id,
                name: d.name,
                role: d.role,
                specialty: d.specialty,
                workingDays: d.workingDays,
                workHours: `${d.workStart} - ${d.workEnd}`,
                isLead: d.isLead,
                services: d.assignedServices.map((s) => s.treatment.name),
            })),
        });
    } catch (error) {
        console.error('Bot fetch doctors error:', error);
        return res.status(500).json({ message: 'Failed to load active doctors.' });
    }
});

function formatHHMMTo12Hour(hhmm?: string | null): string | null {
    if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return hhmm ?? null;
    const [hStr, mStr] = hhmm.trim().split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

// GET /api/bot/clinic-info - Live clinic hours (including Ramadan/breaks), upcoming holidays, and treatment prices
router.get('/clinic-info', async (_req: Request, res: Response) => {
    try {
        const todayStr = getKarachiTodayStr();
        const { startOfDay } = getKarachiDayBoundaries(todayStr);

        const [settings, upcomingHolidays, treatments] = await Promise.all([
            prisma.systemSettings.findUnique({ where: { id: 'settings' } }),
            prisma.clinicHoliday.findMany({
                where: { isActive: true, endDate: { gte: startOfDay } },
                orderBy: { startDate: 'asc' },
                take: 15,
                select: { id: true, title: true, startDate: true, endDate: true, reason: true },
            }),
            prisma.treatment.findMany({
                where: { isActive: true, showOnWeb: true, deletedAt: null },
                orderBy: [{ category: 'asc' }, { name: 'asc' }],
                select: {
                    name: true,
                    category: true,
                    price: true,
                    isMultiSession: true,
                    description: true,
                },
            }),
        ]);

        const workingDays = (settings?.weeklyWorkingDays || 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday')
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean);
        const allDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        const closedDays = allDays.filter((d) => !workingDays.some((w) => w.toLowerCase() === d.toLowerCase()));

        const workStart = settings?.workDayStart || '12:00';
        const workEnd = settings?.workDayEnd || '20:00';

        const servicesByCategory: Record<string, Array<{ name: string; pricePkr: number; isMultiSession: boolean; description: string | null }>> = {};
        for (const t of treatments) {
            if (!servicesByCategory[t.category]) servicesByCategory[t.category] = [];
            servicesByCategory[t.category].push({
                name: t.name,
                pricePkr: t.price,
                isMultiSession: t.isMultiSession,
                description: t.description ?? null,
            });
        }

        return res.json({
            clinic: {
                name: settings?.clinicName || 'Elite Dental & Aesthetic Centre',
                address: settings?.clinicAddress || 'Office# 6, 1st Floor, Doctors Plaza, G-8 Markaz (next to IDC), Islamabad',
                whatsappNumber: settings?.whatsappNumber || '+92 314 5475528',
                mobilePhone: settings?.mobilePhone || '0303-5080011',
                landlinePhone: settings?.landlinePhone || '051-2340093',
            },
            workingHours: {
                workStart24: workStart,
                workEnd24: workEnd,
                workStart12: formatHHMMTo12Hour(workStart),
                workEnd12: formatHHMMTo12Hour(workEnd),
                breakStart12: formatHHMMTo12Hour(settings?.breakStart),
                breakEnd12: formatHHMMTo12Hour(settings?.breakEnd),
                workingDays,
                closedDays,
                slotDurationMin: settings?.slotDurationMin ?? 10,
            },
            upcomingHolidays: upcomingHolidays.map((h) => ({
                title: h.title,
                startDate: h.startDate.toISOString().slice(0, 10),
                endDate: h.endDate.toISOString().slice(0, 10),
                reason: h.reason || null,
            })),
            servicesByCategory,
        });
    } catch (error) {
        console.error('Bot clinic-info error:', error);
        return res.status(500).json({ message: 'Failed to load clinic information.' });
    }
});

/**
 * Resolves patient-supplied service string or treatmentId to canonical Treatment record.
 */
export async function resolveCanonicalTreatment(serviceType?: string, treatmentId?: string) {
    const publicFilter = { isActive: true, showOnWeb: true, deletedAt: null };
    if (treatmentId) {
        const tr = await prisma.treatment.findFirst({ where: { id: treatmentId, ...publicFilter } });
        if (tr) return tr;
    }

    if (!serviceType) {
        const consult = await prisma.treatment.findFirst({
            where: { name: { contains: 'Consultation', mode: 'insensitive' }, ...publicFilter },
        });
        if (consult) return consult;
        return await prisma.treatment.findFirst({ where: publicFilter });
    }

    const clean = serviceType.trim().toLowerCase();

    // 1. Direct contains match
    const directMatch = await prisma.treatment.findFirst({
        where: { name: { contains: clean, mode: 'insensitive' }, ...publicFilter },
    });
    if (directMatch) return directMatch;

    // 2. Canonical mapping for common patient phrasing & categories
    let targetName: string | null = null;
    if (clean.includes('check') || clean.includes('consult') || clean.includes('exam') || clean.includes('visit') || clean.includes('doctor')) {
        targetName = 'General Consultation & Dental Checkup';
    } else if (clean.includes('deep scale') || clean.includes('deep clean') || clean.includes('gum clean')) {
        targetName = 'Deep Scaling';
    } else if (clean.includes('full mouth') || clean.includes('polish')) {
        targetName = 'Full Mouth Scaling & Polishing';
    } else if (clean.includes('scale') || clean.includes('clean') || clean.includes('scaling')) {
        targetName = 'Basic Scaling';
    } else if (clean.includes('wisdom')) {
        targetName = 'Wisdom Tooth Extraction';
    } else if (clean.includes('surgical extract')) {
        targetName = 'Surgical Extraction';
    } else if (clean.includes('extract') || clean.includes('remove') || clean.includes('pull')) {
        targetName = 'Simple Extraction';
    } else if (clean.includes('laser white')) {
        targetName = 'Laser Whitening';
    } else if (clean.includes('german white')) {
        targetName = 'German Whitening Kit';
    } else if (clean.includes('white') || clean.includes('bleach')) {
        targetName = 'American Whitening Kit';
    } else if ((clean.includes('multi') && clean.includes('rct')) || clean.includes('molar rct')) {
        targetName = 'Multi Canal RCT';
    } else if (clean.includes('rct') || clean.includes('root canal')) {
        targetName = 'Single Canal RCT';
    } else if (clean.includes('german implant')) {
        targetName = 'German Implant Kit';
    } else if (clean.includes('american implant')) {
        targetName = 'American Implant Kit';
    } else if (clean.includes('korean implant')) {
        targetName = 'Korean Implant Kit';
    } else if (clean.includes('implant')) {
        targetName = 'German Implant Kit';
    } else if (clean.includes('ceramic brace')) {
        targetName = 'Ceramic Braces';
    } else if (clean.includes('brace')) {
        targetName = 'Metal Braces';
    } else if (clean.includes('align') || clean.includes('invisalign')) {
        targetName = 'Invisible Aligners';
    } else if (clean.includes('lumineer')) {
        targetName = 'Lumineers (per tooth)';
    } else if (clean.includes('porcelain veneer')) {
        targetName = 'Porcelain Veneer (per tooth)';
    } else if (clean.includes('veneer')) {
        targetName = 'Composite Veneer (per tooth)';
    }

    if (targetName) {
        const aliasMatch = await prisma.treatment.findFirst({
            where: { name: { equals: targetName, mode: 'insensitive' }, ...publicFilter },
        });
        if (aliasMatch) return aliasMatch;
    }

    const defaultConsult = await prisma.treatment.findFirst({
        where: { name: { contains: 'Consultation', mode: 'insensitive' }, ...publicFilter },
    });
    if (defaultConsult) return defaultConsult;

    return await prisma.treatment.findFirst({ where: publicFilter });
}

/**
 * Resolves WhatsApp bot treatment with awareness of the patient's active ongoing (IN_PROGRESS) cases.
 * Example: If a patient with an ongoing "American Implant Kit" requests a generic "next implant visit"
 * or "follow-up session", this matches their active "American Implant Kit" rather than defaulting to
 * "German Implant Kit" or "General Consultation".
 */
export async function resolvePatientAwareBotTreatment(
    rawPhone?: string,
    serviceType?: string,
    treatmentId?: string
) {
    if (treatmentId) {
        return resolveCanonicalTreatment(serviceType, treatmentId);
    }

    if (rawPhone) {
        const canonicalPhone = normalizePhone(rawPhone);
        const activePlans = await prisma.patientTreatment.findMany({
            where: {
                clinicalStatus: 'IN_PROGRESS',
                patient: { phone: canonicalPhone, deletedAt: null },
                treatment: { isActive: true, deletedAt: null },
            },
            include: { treatment: true },
            orderBy: { updatedAt: 'desc' },
        });

        if (activePlans.length > 0) {
            const clean = (serviceType || '').trim().toLowerCase();

            // 1. Exact treatment name match against active plans
            const exactPlan = activePlans.find(
                (pt) => clean && pt.treatment.name.toLowerCase() === clean
            );
            if (exactPlan) return exactPlan.treatment;

            // 2. Generic follow-up / next session phrasing -> continue most recent active ongoing case
            const isGenericFollowUp =
                !clean ||
                clean.includes('follow') ||
                clean.includes('next session') ||
                clean.includes('next visit') ||
                clean.includes('ongoing') ||
                clean.includes('continue');
            if (isGenericFollowUp) {
                return activePlans[0].treatment;
            }

            // 3. Generic category match (e.g., patient says "implant" while having "American Implant Kit" ongoing,
            // without explicitly naming a different origin like "german" or "korean")
            const explicitOrigins = ['german', 'american', 'korean', 'metal', 'ceramic', 'invisible', 'composite', 'porcelain', 'lumineer'];
            const mentionedOrigins = explicitOrigins.filter((o) => clean.includes(o));

            const categoryFamilies = [
                { keywords: ['implant'], match: 'implant' },
                { keywords: ['rct', 'root canal'], match: 'rct' },
                { keywords: ['brace', 'align', 'ortho'], match: 'brace' },
                { keywords: ['align', 'invisalign'], match: 'aligner' },
                { keywords: ['veneer', 'lumineer'], match: 'veneer' },
                { keywords: ['scale', 'scaling', 'clean'], match: 'scaling' },
            ];

            for (const fam of categoryFamilies) {
                if (fam.keywords.some((kw) => clean.includes(kw))) {
                    const matchingPlan = activePlans.find((pt) => {
                        const planName = pt.treatment.name.toLowerCase();
                        if (!planName.includes(fam.match)) return false;
                        // If patient specified an explicit origin/material, ensure it matches the active plan
                        if (mentionedOrigins.length > 0) {
                            return mentionedOrigins.every((o) => planName.includes(o));
                        }
                        return true;
                    });
                    if (matchingPlan) {
                        return matchingPlan.treatment;
                    }
                }
            }
        }
    }

    return resolveCanonicalTreatment(serviceType, treatmentId);
}

// POST /api/bot/check-availability
router.post('/check-availability', async (req: Request, res: Response) => {
    try {
        const { date, time: rawTime, serviceType, treatmentId, doctorId, doctorName, phone } = req.body;
        if (!date || !rawTime) {
            return res.status(400).json({ message: 'Missing date or time' });
        }
        const time = normalizeBotTime(rawTime);
        if (!time) {
            return res.status(400).json({ message: 'Invalid time format. Please provide time like 14:30 or 2:30 PM.' });
        }

        let resolvedDoctorId: string | undefined = doctorId && doctorId !== 'any' ? doctorId : undefined;
        if (!resolvedDoctorId && doctorName && String(doctorName).toLowerCase() !== 'any') {
            const doc = await prisma.doctor.findFirst({
                where: { isActive: true, name: { contains: String(doctorName).trim(), mode: 'insensitive' } },
                select: { id: true },
            });
            if (doc) resolvedDoctorId = doc.id;
        }

        // Check weekly working days and holidays
        const settings = await prisma.systemSettings.findUnique({ where: { id: 'settings' } });
        const weeklyWorkingDays = settings?.weeklyWorkingDays
            ? settings.weeklyWorkingDays.split(',').map((d: string) => d.trim().toLowerCase())
            : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

        const targetDate = new Date(`${date}T12:00:00+05:00`);
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const targetDayName = dayNames[targetDate.getUTCDay()];

        if (!weeklyWorkingDays.includes(targetDayName)) {
            const capitalized = targetDayName.charAt(0).toUpperCase() + targetDayName.slice(1);
            return res.json({
                isAvailable: false,
                message: `The clinic is closed on ${capitalized}s. Please select a working day.`,
            });
        }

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
                isAvailable: false,
                message: `The clinic will remain closed for ${holiday.title}. Please select a date after the holiday closure.`,
            });
        }

        const docCheck = await checkDoctorAvailability(date, resolvedDoctorId);
        if (!docCheck.available) {
            return res.json({
                isAvailable: false,
                message: docCheck.reason || 'The doctor is unavailable on the requested date.',
            });
        }

        if (exceedsMaxBookingHorizon(date, settings?.maxBookingDaysAhead ?? 60)) {
            return res.json({
                isAvailable: false,
                message: `Appointments can only be booked up to ${settings?.maxBookingDaysAhead ?? 60} days ahead.`,
            });
        }

        const treatment = await resolvePatientAwareBotTreatment(phone, serviceType, treatmentId);
        const treatmentDuration = settings?.slotDurationMin || 10;
        const treatmentName = treatment?.name || 'General Consultation & Dental Checkup';

        const startTimeStamp = parseKarachiDateTime(date, time);
        const endTimeStamp = new Date(startTimeStamp.getTime() + treatmentDuration * 60000);
        const [reqH, reqM] = time.split(':').map(Number);
        const reqMin = reqH * 60 + reqM;

        if (isOverlappingBreak(reqMin, reqMin + treatmentDuration, settings?.breakStart, settings?.breakEnd)) {
            return res.json({
                isAvailable: false,
                message: 'That slot overlaps the clinic break window. Please choose another time.',
            });
        }

        if (violatesAdvanceNotice(startTimeStamp, new Date(), settings?.advanceNoticeMin ?? 0)) {
            return res.json({
                isAvailable: false,
                message: `Bookings require at least ${settings?.advanceNoticeMin ?? 0} minutes advance notice.`,
            });
        }

        // Check clinic working hours
        const workEnd = settings?.workDayEnd || '20:00';
        const [endH, endM] = workEnd.split(':').map(Number);
        const closingTime = new Date(endOfDay);
        closingTime.setHours(endH, endM, 0, 0);

        if (endTimeStamp.getTime() > closingTime.getTime()) {
            return res.json({
                isAvailable: false,
                message: `The clinic closes at ${workEnd}. A ${treatmentDuration}-minute treatment starting at ${time} cannot be accommodated.`,
            });
        }

        const bufferPadMs = (settings?.bufferMin ?? 0) * 60_000;
        const candidates = (await getEligibleDoctorsForBooking(treatment?.id, resolvedDoctorId)).filter(
            (d) => isDoctorWorkingOnDate(d.workingDays, date) && !isDoctorOnLeave(d, date)
        );
        let freeDoctor: (typeof candidates)[0] | null = null;
        for (const candidate of candidates) {
            const conflict = await prisma.appointment.findFirst({
                where: {
                    doctorId: candidate.id,
                    status: { notIn: ['CANCELLED'] },
                    AND: [
                        { startTime: { lt: new Date(endTimeStamp.getTime() + bufferPadMs) } },
                        { endTime: { gt: new Date(startTimeStamp.getTime() - bufferPadMs) } },
                    ],
                },
            });
            if (!conflict) {
                freeDoctor = candidate;
                break;
            }
        }

        if (!freeDoctor) {
            return res.json({
                isAvailable: false,
                message: 'This time slot is already booked or overlaps with an existing appointment.',
            });
        }

        return res.json({
            isAvailable: true,
            durationMin: treatmentDuration,
            treatmentName,
            doctorId: freeDoctor.id,
            doctorName: freeDoctor.name,
            message: `Time slot is available for ${treatmentName} (${treatmentDuration} min) with ${freeDoctor.name}!`,
        });
    } catch (error) {
        console.error('Error in check-availability:', error);
        return res.status(500).json({ message: 'Internal server error while checking availability.' });
    }
});

// POST /api/bot/book-appointment
router.post('/book-appointment', async (req: Request, res: Response) => {
    try {
        const { patientName, phone, age, date, time: rawTime, serviceType, patientTreatmentId, doctorId, doctorName, medicalAlerts } = req.body;

        if (!patientName || !phone || !date || !rawTime) {
            return res.status(400).json({
                message: 'Missing required fields: please provide patientName, phone, date, and time',
            });
        }

        const time = normalizeBotTime(rawTime);
        if (!time) {
            return res.status(400).json({
                message: 'Invalid time format. Please provide time like 14:30 or 2:30 PM.',
            });
        }

        let resolvedDoctorId: string | undefined = doctorId && doctorId !== 'any' ? doctorId : undefined;
        if (!resolvedDoctorId && doctorName && String(doctorName).toLowerCase() !== 'any') {
            const doc = await prisma.doctor.findFirst({
                where: { isActive: true, name: { contains: String(doctorName).trim(), mode: 'insensitive' } },
                select: { id: true },
            });
            if (doc) resolvedDoctorId = doc.id;
        }

        const treatment = await resolvePatientAwareBotTreatment(phone, serviceType);
        const treatmentId = treatment?.id;

        const cleanMedicalAlerts = typeof medicalAlerts === 'string' && medicalAlerts.trim() && !/^(none|no|nil|n\/a|-)$/i.test(medicalAlerts.trim())
            ? medicalAlerts.trim().slice(0, 1000)
            : undefined;

        const result = await createAppointment({
            patientName,
            phone,
            age,
            date,
            time,
            treatmentId: treatmentId as string,
            doctorId: resolvedDoctorId,
            medicalAlerts: cleanMedicalAlerts,
            bookedBy: 'WHATSAPP_BOT',
            patientTreatmentId: patientTreatmentId || undefined,
            notes: `Booked via WhatsApp for ${patientName}. Age: ${age || 'N/A'}. Service: ${treatment?.name || serviceType || 'General Consultation & Dental Checkup'}`,
        });

        if (!result.success) {
            return res.status(result.status || 400).json({
                message: result.error || 'Failed to book appointment.',
            });
        }

        return res.status(201).json({
            message: 'Appointment successfully created!',
            doctorName: result.appointment?.doctor?.name || 'Attending Dentist',
            appointment: result.appointment,
        });
    } catch (error) {
        console.error('Bot booking error:', error);
        return res.status(500).json({ message: 'Internal server error while processing the appointment.' });
    }
});

// POST /api/bot/confirm - Confirm today's or upcoming appointment from WhatsApp reminder button
router.post('/confirm', async (req: Request, res: Response) => {
    try {
        const { phone, currentDate, appointmentId } = req.body || {};
        if (!phone) {
            return res.status(400).json({ message: 'Missing required field: phone' });
        }

        const canonicalPhone = normalizePhone(phone);
        const patient = await prisma.user.findFirst({
            where: { phone: canonicalPhone },
        });

        if (!patient) {
            return res.status(404).json({ message: 'Patient not found with this phone number.' });
        }

        let targetAppointment = null;

        if (appointmentId) {
            targetAppointment = await prisma.appointment.findFirst({
                where: {
                    id: appointmentId,
                    patientId: patient.id,
                    status: { in: ['SCHEDULED', 'RESCHEDULED', 'CONFIRMED'] },
                },
                include: { treatment: true, doctor: { select: { name: true } } },
            });
        } else {
            const targetDateKey = currentDate || getKarachiTodayStr();
            const { startOfDay, endOfDay } = getKarachiDayBoundaries(targetDateKey);

            // Prefer today's appointment first, then nearest upcoming appointment
            targetAppointment =
                (await prisma.appointment.findFirst({
                    where: {
                        patientId: patient.id,
                        status: { in: ['SCHEDULED', 'RESCHEDULED', 'CONFIRMED'] },
                        startTime: { gte: startOfDay, lte: endOfDay },
                    },
                    orderBy: { startTime: 'asc' },
                    include: { treatment: true, doctor: { select: { name: true } } },
                })) ||
                (await prisma.appointment.findFirst({
                    where: {
                        patientId: patient.id,
                        status: { in: ['SCHEDULED', 'RESCHEDULED', 'CONFIRMED'] },
                        startTime: { gt: new Date() },
                    },
                    orderBy: { startTime: 'asc' },
                    include: { treatment: true, doctor: { select: { name: true } } },
                }));
        }

        if (!targetAppointment) {
            return res.status(404).json({ message: 'No active upcoming appointment found to confirm.' });
        }

        const updatedAppointment =
            targetAppointment.status === 'CONFIRMED'
                ? targetAppointment
                : await prisma.appointment.update({
                    where: { id: targetAppointment.id },
                    data: { status: 'CONFIRMED' },
                    include: { treatment: true, doctor: { select: { name: true } } },
                });

        return res.json({
            message: 'Appointment confirmed!',
            appointment: {
                id: updatedAppointment.id,
                status: updatedAppointment.status,
                treatmentName: updatedAppointment.treatment?.name || 'Dental Visit',
                doctorName: updatedAppointment.doctor?.name || 'Attending Dentist',
                date: formatDate(updatedAppointment.startTime, 'medium'),
                time: formatTime(updatedAppointment.startTime),
            },
        });
    } catch (error) {
        console.error('Bot confirm error:', error);
        return res.status(500).json({ message: 'Internal server error while confirming appointment.' });
    }
});

// PATCH /api/bot/cancel
router.patch('/cancel', async (req: Request, res: Response) => {
    try {
        const { phone, currentDate, appointmentId, fromReminder } = req.body;
        if (!phone) {
            return res.status(400).json({ message: 'Missing required fields: please provide phone' });
        }

        const canonicalPhone = normalizePhone(phone);
        const patient = await prisma.user.findFirst({
            where: { phone: canonicalPhone },
        });

        if (!patient) {
            return res.status(404).json({ message: 'Patient not found with this phone number.' });
        }

        let appointmentQuery: any = {
            patientId: patient.id,
            status: { in: ['SCHEDULED', 'RESCHEDULED', 'CONFIRMED'] },
            startTime: { gt: new Date() },
        };

        if (appointmentId) {
            appointmentQuery.id = appointmentId;
        } else if (currentDate) {
            const { startOfDay, endOfDay } = getKarachiDayBoundaries(currentDate);
            appointmentQuery.startTime = { gte: startOfDay, lte: endOfDay };
        } else {
            const upcomingAppointments = await prisma.appointment.findMany({
                where: appointmentQuery,
                orderBy: { startTime: 'asc' },
            });

            if (upcomingAppointments.length === 0) {
                return res.status(404).json({ message: 'No upcoming appointments found for this patient.' });
            }

            if (upcomingAppointments.length > 1) {
                return res.status(400).json({
                    message: 'Multiple upcoming appointments found. Please specify which date you want to cancel.',
                    appointments: upcomingAppointments.map((a) => ({
                        id: a.id,
                        date: a.startTime.toISOString().split('T')[0],
                        time: a.startTime.toISOString().split('T')[1].substring(0, 5),
                    })),
                });
            }

            appointmentQuery.id = upcomingAppointments[0].id;
        }

        const targetAppointment = await prisma.appointment.findFirst({
            where: appointmentQuery,
            include: { treatment: true },
        });

        if (!targetAppointment) {
            return res.status(404).json({ message: 'No matching appointment found to cancel.' });
        }

        const settings = await prisma.systemSettings.findUnique({ where: { id: 'settings' } });
        const cutoffHours = settings?.cancellationCutoffHours ?? 12;
        if (!fromReminder && violatesCancellationCutoff(targetAppointment.startTime, new Date(), cutoffHours)) {
            return res.status(400).json({
                message: `Cancellations inside ${cutoffHours} hours of the visit must be handled by calling the clinic desk.`,
            });
        }

        const updatedAppointment = await prisma.appointment.update({
            where: { id: targetAppointment.id },
            data: { status: 'CANCELLED' },
        });

        if (targetAppointment.googleEventId) {
            deleteCalendarEvent(targetAppointment.googleEventId).catch((err) =>
                console.error('Bot cancel calendar error:', err)
            );
        }

        return res.json({
            message: 'Appointment successfully cancelled.',
            appointment: updatedAppointment,
        });
    } catch (error) {
        console.error('Bot cancel error:', error);
        return res.status(500).json({ message: 'Internal server error while cancelling appointment.' });
    }
});

// PATCH /api/bot/reschedule
router.patch('/reschedule', async (req: Request, res: Response) => {
    try {
        const { phone, currentDate, newDate, newTime: rawNewTime, appointmentId } = req.body;
        if (!phone || !newDate || !rawNewTime) {
            return res.status(400).json({
                message: 'Missing required fields: please provide phone, newDate, and newTime',
            });
        }
        const newTime = normalizeBotTime(rawNewTime);
        if (!newTime) {
            return res.status(400).json({
                message: 'Invalid newTime format. Please provide time like 14:30 or 2:30 PM.',
            });
        }

        const canonicalPhone = normalizePhone(phone);
        const patient = await prisma.user.findFirst({
            where: { phone: canonicalPhone },
        });

        if (!patient) {
            return res.status(404).json({ message: 'Patient not found with this phone number.' });
        }

        let appointmentQuery: any = {
            patientId: patient.id,
            status: { in: ['SCHEDULED', 'RESCHEDULED', 'CONFIRMED'] },
            startTime: { gt: new Date() },
        };

        if (appointmentId) {
            appointmentQuery.id = appointmentId;
        } else if (currentDate) {
            const { startOfDay, endOfDay } = getKarachiDayBoundaries(currentDate);
            appointmentQuery.startTime = { gte: startOfDay, lte: endOfDay };
        } else {
            const upcomingAppointments = await prisma.appointment.findMany({
                where: appointmentQuery,
                orderBy: { startTime: 'asc' },
            });

            if (upcomingAppointments.length === 0) {
                return res.status(404).json({ message: 'No upcoming appointments found for this patient.' });
            }

            if (upcomingAppointments.length > 1) {
                return res.status(400).json({
                    message: 'Multiple upcoming appointments found. Please specify which appointment to reschedule.',
                    appointments: upcomingAppointments.map((a) => ({
                        id: a.id,
                        date: a.startTime.toISOString().split('T')[0],
                        time: a.startTime.toISOString().split('T')[1].substring(0, 5),
                    })),
                });
            }

            appointmentQuery.id = upcomingAppointments[0].id;
        }

        const targetAppointment = await prisma.appointment.findFirst({
            where: appointmentQuery,
            include: { treatment: true },
        });

        if (!targetAppointment) {
            return res.status(404).json({ message: 'No matching upcoming appointment found to reschedule.' });
        }

        if (isSundayInKarachi(newDate)) {
            return res.status(400).json({
                message: 'The clinic is closed on Sundays. Please select a different day (Monday-Saturday).',
            });
        }

        const newStartTime = parseKarachiDateTime(newDate, newTime);
        const existingDurationMin = Math.max(
            5,
            Math.round((targetAppointment.endTime.getTime() - targetAppointment.startTime.getTime()) / 60000)
        );
        const durationMin = existingDurationMin || 10;
        const newEndTime = new Date(newStartTime.getTime() + durationMin * 60000);

        const conflict = await prisma.appointment.findFirst({
            where: {
                id: { not: targetAppointment.id },
                ...(targetAppointment.doctorId ? { doctorId: targetAppointment.doctorId } : {}),
                status: { notIn: ['CANCELLED'] },
                AND: [
                    { startTime: { lt: newEndTime } },
                    { endTime: { gt: newStartTime } },
                ],
            },
        });

        if (conflict) {
            return res.status(409).json({
                message: 'That time slot is already booked. Please choose another time.',
            });
        }

        const updatedAppointment = await prisma.appointment.update({
            where: { id: targetAppointment.id },
            data: {
                startTime: newStartTime,
                endTime: newEndTime,
                status: 'RESCHEDULED',
            },
            include: { treatment: true, patient: true },
        });

        if (targetAppointment.googleEventId) {
            updateCalendarEvent({
                eventId: targetAppointment.googleEventId,
                summary: `${targetAppointment.treatment.name} — ${patient.name} (Rescheduled)`,
                description: `Rescheduled via WhatsApp Bot\nTreatment: ${targetAppointment.treatment.name}`,
                startTime: newStartTime,
                endTime: newEndTime,
                patientName: patient.name,
            }).catch((err) => console.error('Bot reschedule calendar error:', err));
        }

        return res.json({
            message: 'Appointment successfully rescheduled!',
            appointment: updatedAppointment,
        });
    } catch (error) {
        console.error('Bot reschedule error:', error);
        return res.status(500).json({ message: 'Internal server error while rescheduling appointment.' });
    }
});

// GET /api/bot/daily-reminders
router.get('/daily-reminders', async (_req: Request, res: Response) => {
    try {
        const todayStr = getKarachiTodayStr();
        const { startOfDay, endOfDay } = getKarachiDayBoundaries(todayStr);

        const appointments = await prisma.appointment.findMany({
            where: {
                status: { in: ['SCHEDULED', 'RESCHEDULED'] },
                startTime: { gte: startOfDay, lte: endOfDay },
            },
            include: {
                patient: { select: { name: true, phone: true } },
                treatment: { select: { name: true, durationMin: true } },
                doctor: { select: { name: true } },
            },
            orderBy: { startTime: 'asc' },
        });

        const reminders = appointments
            .filter((apt) => Boolean(apt.guestPhone || apt.patient?.phone))
            .map((apt) => {
                const patientName = apt.guestName || apt.patient?.name || 'Patient';
                const rawPhone = apt.guestPhone || apt.patient?.phone || '';
                const phone = normalizePhone(rawPhone);
                const timeString = formatTime(apt.startTime);
                const dateString = formatDate(apt.startTime, 'medium');
                const treatmentName = apt.treatment?.name || 'Dental Visit';
                const doctorName = apt.doctor?.name || 'your dentist';

                return {
                    appointmentId: apt.id,
                    patientName,
                    phone,
                    startTime: apt.startTime,
                    treatmentName,
                    doctorName,
                    timeString,
                    dateString,
                    message: `Salam ${patientName}, this is a reminder for your dental appointment for ${treatmentName} with ${doctorName} today at ${timeString} at Elite Dental Centre. Reply CANCEL or RESCHEDULE if needed.`,
                };
            });

        return res.json({ date: todayStr, totalReminders: reminders.length, reminders });
    } catch (error) {
        console.error('Daily reminders error:', error);
        return res.status(500).json({ error: 'Failed to fetch daily reminders' });
    }
});

// GET /api/bot/reminders (1-hour upcoming reminders)
router.get('/reminders', async (_req: Request, res: Response) => {
    try {
        const now = new Date();
        const targetTimeStart = new Date(now.getTime() + 55 * 60000);
        const targetTimeEnd = new Date(now.getTime() + 65 * 60000);

        const upcomingAppointments = await prisma.appointment.findMany({
            where: {
                status: 'SCHEDULED',
                startTime: { gte: targetTimeStart, lte: targetTimeEnd },
            },
            include: {
                patient: { select: { name: true, phone: true } },
                treatment: { select: { name: true } },
                doctor: { select: { name: true } },
            },
        });

        const reminders = upcomingAppointments.map((appt) => {
            const timeString = new Date(appt.startTime).toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
                timeZone: 'Asia/Karachi',
            });
            const doctorName = appt.doctor?.name || 'your dentist';

            return {
                appointmentId: appt.id,
                patientName: appt.patient.name,
                phone: appt.patient.phone,
                treatment: appt.treatment.name,
                doctorName,
                startTime: appt.startTime,
                formattedTime: timeString,
                message: `Salam ${appt.patient.name}, this is a reminder for your upcoming appointment for ${appt.treatment.name} with ${doctorName} at ${timeString} today.`,
            };
        });

        return res.json({ count: reminders.length, reminders });
    } catch (error) {
        console.error('Bot 1-hr reminders error:', error);
        return res.status(500).json({ message: 'Internal server error while fetching reminders' });
    }
});

export default router;

