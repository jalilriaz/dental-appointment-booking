import prisma from "../prisma";
import { Prisma } from "../../generated/client";
import { getKarachiDayBoundaries, parseKarachiDateTime } from "../timezone";
import { exceedsMaxBookingHorizon, hasBufferCollision, isOverlappingBreak, violatesAdvanceNotice } from "../bookingRules";

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DEFAULT_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const getKarachiWeekday = (dateStr: string) => DAY_NAMES[new Date(`${dateStr}T12:00:00+05:00`).getUTCDay()];
const fmtTime = (hh: number, mm: number) => `${hh === 0 ? 12 : hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "PM" : "AM"}`;

export async function resolveDoctorId(requestedId?: string | null): Promise<string> {
    if (requestedId) {
        const doc = await prisma.doctor.findUnique({ where: { id: requestedId }, select: { id: true, isActive: true, acceptingBookings: true } });
        if (!doc || !doc.isActive || !doc.acceptingBookings) throw new Error("DOCTOR_UNAVAILABLE");
        return doc.id;
    }
    const doc = await prisma.doctor.findFirst({ where: { isActive: true, acceptingBookings: true }, orderBy: [{ isLead: "desc" }, { createdAt: "asc" }], select: { id: true } });
    if (!doc) throw new Error("NO_BOOKABLE_DOCTOR");
    return doc.id;
}

async function validateDayAndDoctor(date: string, doctorId?: string | null) {
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(date);
    const [settings, holiday] = await Promise.all([
        prisma.systemSettings.findUnique({ where: { id: "settings" } }),
        prisma.clinicHoliday.findFirst({ where: { isActive: true, startDate: { lte: endOfDay }, endDate: { gte: startOfDay } } }),
    ]);

    const workDays = settings?.weeklyWorkingDays
        ? settings.weeklyWorkingDays.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean)
        : DEFAULT_DAYS;
    const dayName = getKarachiWeekday(date);
    if (!workDays.includes(dayName)) {
        return { ok: false as const, reason: `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} is a weekly clinic off-day.`, settings };
    }
    if (holiday) {
        return { ok: false as const, reason: `The clinic is closed for ${holiday.title}.`, isHoliday: true, holidayTitle: holiday.title, settings };
    }
    const maxHorizon = settings?.maxBookingDaysAhead ?? 60;
    if (exceedsMaxBookingHorizon(date, maxHorizon)) {
        return { ok: false as const, reason: `Advance booking window is ${maxHorizon} days.`, settings };
    }

    const doc = doctorId
        ? await prisma.doctor.findUnique({ where: { id: doctorId } })
        : await prisma.doctor.findFirst({ where: { isActive: true, acceptingBookings: true }, orderBy: [{ isLead: "desc" }, { createdAt: "asc" }] });

    if (!doc || !doc.isActive || !doc.acceptingBookings) {
        return { ok: false as const, reason: "The attending doctor is currently unavailable for appointments.", settings };
    }
    if (doc.unavailableFrom && doc.unavailableTo && doc.unavailableFrom <= endOfDay && doc.unavailableTo >= startOfDay) {
        return { ok: false as const, reason: doc.unavailableReason || "Doctor is on scheduled leave on this date.", settings };
    }
    return { ok: true as const, doctorId: doc.id, settings };
}

export async function getAvailableSlots(input: { date: string; treatmentDuration: number; doctorId?: string | null; isInternal: boolean; excludeAppointmentId?: string }) {
    const dayCheck = await validateDayAndDoctor(input.date, input.doctorId);
    if (!dayCheck.ok) {
        return { slots: [], dayOff: true, reason: dayCheck.reason, isHoliday: (dayCheck as any).isHoliday, holidayTitle: (dayCheck as any).holidayTitle };
    }

    const { settings, doctorId } = dayCheck;
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(input.date);
    const existing = await prisma.appointment.findMany({
        where: {
            startTime: { gte: startOfDay, lte: endOfDay },
            status: { notIn: ["CANCELLED"] },
            ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}),
        },
        select: { startTime: true, endTime: true },
    });

    const workStartMin = toMinutes(settings?.workDayStart || "12:00");
    const workEndMin = toMinutes(settings?.workDayEnd || "20:00");
    const step = settings?.slotDurationMin || 30;
    const bufferMin = settings?.bufferMin ?? 0;
    const noticeMin = settings?.advanceNoticeMin ?? 60;
    const now = new Date();
    const slots = [];

    for (let min = workStartMin; min < workEndMin; min += step) {
        const endMin = min + input.treatmentDuration;
        if (endMin > workEndMin || isOverlappingBreak(min, endMin, settings?.breakStart, settings?.breakEnd)) continue;

        const h = Math.floor(min / 60), m = min % 60;
        const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        const slotStart = parseKarachiDateTime(input.date, value);
        const slotEnd = new Date(slotStart.getTime() + input.treatmentDuration * 60000);
        const occupied = hasBufferCollision(slotStart, slotEnd, existing, bufferMin);
        const isPast = slotStart.getTime() <= now.getTime();
        const tooSoon = !input.isInternal && violatesAdvanceNotice(slotStart, now, noticeMin);

        slots.push({ value, label: fmtTime(h, m), endLabel: fmtTime(Math.floor(endMin / 60), endMin % 60), available: !occupied && !isPast && !tooSoon });
    }
    return { slots, dayOff: false, doctorId };
}

export async function checkSlot(input: {
    date: string; time: string; durationMin: number; doctorId?: string | null; isPublicChannel: boolean; excludeAppointmentId?: string; tx?: Prisma.TransactionClient;
}): Promise<{ ok: true; doctorId: string; startTime: Date; endTime: Date } | { ok: false; status: 400 | 409; code: string; reason: string }> {
    const dayCheck = await validateDayAndDoctor(input.date, input.doctorId);
    if (!dayCheck.ok) return { ok: false, status: 400, code: "DAY_UNAVAILABLE", reason: dayCheck.reason };

    const { settings, doctorId } = dayCheck;
    const workStart = settings?.workDayStart || "12:00";
    const workEnd = settings?.workDayEnd || "20:00";
    const reqMin = toMinutes(input.time);
    const endMin = reqMin + input.durationMin;
    if (reqMin < toMinutes(workStart) || endMin > toMinutes(workEnd)) {
        return { ok: false, status: 400, code: "OUTSIDE_HOURS", reason: `Clinic working hours are ${workStart} to ${workEnd}.` };
    }
    if (isOverlappingBreak(reqMin, endMin, settings?.breakStart, settings?.breakEnd)) {
        return { ok: false, status: 400, code: "BREAK_WINDOW", reason: "That slot overlaps the clinic break window." };
    }

    const startTime = parseKarachiDateTime(input.date, input.time);
    const endTime = new Date(startTime.getTime() + input.durationMin * 60000);
    if (input.isPublicChannel && violatesAdvanceNotice(startTime, new Date(), settings?.advanceNoticeMin ?? 60)) {
        return { ok: false, status: 400, code: "ADVANCE_NOTICE", reason: `Bookings require at least ${settings?.advanceNoticeMin ?? 60} minutes advance notice.` };
    }

    const db = input.tx || prisma;
    const padMs = (settings?.bufferMin ?? 0) * 60_000;
    const conflict = await db.appointment.findFirst({
        where: {
            ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}),
            status: { notIn: ["CANCELLED"] },
            AND: [{ startTime: { lt: new Date(endTime.getTime() + padMs) } }, { endTime: { gt: new Date(startTime.getTime() - padMs) } }],
        },
        select: { id: true },
    });
    if (conflict) return { ok: false, status: 409, code: "DOUBLE_BOOKING", reason: "This time slot is already booked or overlaps with an existing appointment." };
    return { ok: true, doctorId, startTime, endTime };
}
