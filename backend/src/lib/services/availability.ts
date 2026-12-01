import prisma from "../prisma";
import { Prisma } from "../../generated/client";
import { getKarachiDayBoundaries, parseKarachiDateTime } from "../timezone";
import { exceedsMaxBookingHorizon, isOverlappingBreak, violatesAdvanceNotice } from "../bookingRules";
import { classifySlot, isPackedCandidate, toKarachiMin } from "./slotReasons";

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DEFAULT_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const toMinutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const getKarachiWeekday = (dateStr: string) => DAY_NAMES[new Date(`${dateStr}T12:00:00+05:00`).getUTCDay()];
const fmtTime = (hh: number, mm: number) => `${hh === 0 ? 12 : hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, "0")} ${hh >= 12 ? "PM" : "AM"}`;
const isAnySentinel = (id?: string | null) => id === "any" || id === "first-available";

export async function resolveDoctorId(
    requestedId?: string | null,
    ctx?: { date?: string; time?: string; durationMin?: number; treatmentId?: string; isPublicChannel?: boolean; firstAvailable?: boolean }
): Promise<string> {
    if (requestedId && !isAnySentinel(requestedId)) {
        const doc = await prisma.doctor.findUnique({ where: { id: requestedId }, select: { id: true, isActive: true, acceptingBookings: true } });
        if (!doc || !doc.isActive || !doc.acceptingBookings) throw new Error("DOCTOR_UNAVAILABLE");
        return doc.id;
    }
    const bookable = await prisma.doctor.findMany({
        where: { isActive: true, acceptingBookings: true },
        orderBy: [{ isLead: "desc" }, { displayOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true },
    });
    if (bookable.length === 0) throw new Error("NO_BOOKABLE_DOCTOR");
    if (bookable.length === 1) return bookable[0].id;
    if (!ctx?.firstAvailable && !isAnySentinel(requestedId)) throw new Error("DOCTOR_SELECTION_REQUIRED");
    if (ctx?.date && ctx?.time && ctx?.durationMin) {
        for (const d of bookable) {
            const probe = await checkSlot({ date: ctx.date, time: ctx.time, durationMin: ctx.durationMin, doctorId: d.id, treatmentId: ctx.treatmentId, isPublicChannel: Boolean(ctx.isPublicChannel) });
            if (probe.ok) return d.id;
        }
    }
    return bookable[0].id;
}

async function validateDayAndDoctor(date: string, doctorId: string, treatmentId?: string) {
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(date);
    const [settings, holiday, doc] = await Promise.all([
        prisma.systemSettings.findUnique({ where: { id: "settings" } }),
        prisma.clinicHoliday.findFirst({ where: { isActive: true, startDate: { lte: endOfDay }, endDate: { gte: startOfDay } } }),
        prisma.doctor.findUnique({ where: { id: doctorId } }),
    ]);

    if (!doc || !doc.isActive || !doc.acceptingBookings) {
        return { ok: false as const, reason: "The attending doctor is currently unavailable for appointments." };
    }
    if (treatmentId) {
        const performs = await prisma.doctorTreatment.findUnique({ where: { doctorId_treatmentId: { doctorId: doc.id, treatmentId } }, select: { id: true } });
        if (!performs) return { ok: false as const, reason: `${doc.name} does not perform the selected treatment.` };
    }
    const workDays = (doc.weeklyWorkingDays || settings?.weeklyWorkingDays)
        ? (doc.weeklyWorkingDays || settings!.weeklyWorkingDays!).split(",").map((d) => d.trim().toLowerCase()).filter(Boolean)
        : DEFAULT_DAYS;
    const dayName = getKarachiWeekday(date);
    if (!workDays.includes(dayName)) {
        return { ok: false as const, reason: `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} is a weekly off-day.` };
    }
    if (holiday) return { ok: false as const, reason: `The clinic is closed for ${holiday.title}.`, isHoliday: true, holidayTitle: holiday.title };
    const maxHorizon = settings?.maxBookingDaysAhead ?? 60;
    if (exceedsMaxBookingHorizon(date, maxHorizon)) return { ok: false as const, reason: `Advance booking window is ${maxHorizon} days.` };
    if (doc.unavailableFrom && doc.unavailableTo && doc.unavailableFrom <= endOfDay && doc.unavailableTo >= startOfDay) {
        return { ok: false as const, reason: doc.unavailableReason || "Doctor is on scheduled leave on this date." };
    }
    return {
        ok: true as const,
        doctorId: doc.id,
        schedule: {
            workDayStart: doc.workDayStart || settings?.workDayStart || "12:00",
            workDayEnd: doc.workDayEnd || settings?.workDayEnd || "20:00",
            breakStart: doc.breakStart ?? settings?.breakStart ?? null,
            breakEnd: doc.breakEnd ?? settings?.breakEnd ?? null,
            slotDurationMin: doc.slotDurationMin || settings?.slotDurationMin || 30,
            slotPackingEnabled: settings?.slotPackingEnabled ?? true,
            bufferMin: doc.bufferMin ?? settings?.bufferMin ?? 0,
            advanceNoticeMin: settings?.advanceNoticeMin ?? 60,
        },
    };
}

export async function getAvailableSlots(input: { date: string; treatmentDuration: number; treatmentId?: string; doctorId?: string | null; isInternal: boolean; excludeAppointmentId?: string }) {
    let targetDoctorId: string;
    try {
        targetDoctorId = await resolveDoctorId(input.doctorId || "any", { firstAvailable: true });
    } catch {
        return { slots: [], dayOff: true, reason: "The attending doctor is currently unavailable for appointments." };
    }
    const dayCheck = await validateDayAndDoctor(input.date, targetDoctorId, input.treatmentId);
    if (!dayCheck.ok) return { slots: [], dayOff: true, reason: dayCheck.reason, isHoliday: (dayCheck as any).isHoliday, holidayTitle: (dayCheck as any).holidayTitle };

    const { schedule } = dayCheck;
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(input.date);
    const existing = await prisma.appointment.findMany({
        where: { doctorId: targetDoctorId, startTime: { gte: startOfDay, lte: endOfDay }, status: { notIn: ["CANCELLED"] }, ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}) },
        select: { startTime: true, endTime: true },
    });

    const workStartMin = toMinutes(schedule.workDayStart), workEndMin = toMinutes(schedule.workDayEnd);
    const now = new Date(), slots = [];
    const existingEndMins = new Set(existing.map((e) => toKarachiMin(e.endTime)));
    const lastPossibleMin = workEndMin - input.treatmentDuration - schedule.bufferMin;

    for (let min = workStartMin; min < workEndMin; min += schedule.slotDurationMin) {
        const endMin = min + input.treatmentDuration;
        const h = Math.floor(min / 60), m = min % 60;
        const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        const slotStart = parseKarachiDateTime(input.date, value);
        const slotEnd = new Date(slotStart.getTime() + input.treatmentDuration * 60000);
        const base = { value, label: fmtTime(h, m), endLabel: fmtTime(Math.floor(endMin / 60), endMin % 60) };

        if (endMin + schedule.bufferMin > workEndMin) {
            if (input.isInternal) slots.push({ ...base, available: false, reasonCode: "ENDS_AFTER_CLOSING", reasonLabel: "Ends after closing" });
            continue;
        }
        if (isOverlappingBreak(min, endMin, schedule.breakStart, schedule.breakEnd)) {
            if (input.isInternal) slots.push({ ...base, available: false, reasonCode: "BREAK", reasonLabel: "Break" });
            continue;
        }
        if (!input.isInternal && schedule.slotPackingEnabled) {
            const isLast = min + schedule.slotDurationMin > lastPossibleMin;
            if (!isPackedCandidate(min, workStartMin, schedule.breakEnd, existingEndMins, isLast)) continue;
        }
        const status = classifySlot({ slotStart, slotEnd, now, isInternal: input.isInternal, advanceNoticeMin: schedule.advanceNoticeMin, bufferMin: schedule.bufferMin, existing });
        slots.push(status.available ? { ...base, available: true } : { ...base, available: false, reasonCode: status.reasonCode, reasonLabel: status.reasonLabel });
    }
    return { slots, dayOff: false, doctorId: targetDoctorId };
}

export async function checkSlot(input: {
    date: string; time: string; durationMin: number; doctorId: string; treatmentId?: string; isPublicChannel: boolean; allowEndPastClosing?: boolean; excludeAppointmentId?: string; tx?: Prisma.TransactionClient;
}): Promise<{ ok: true; doctorId: string; startTime: Date; endTime: Date; closingWarning?: string } | { ok: false; status: 400 | 409; code: string; reason: string }> {
    const dayCheck = await validateDayAndDoctor(input.date, input.doctorId, input.treatmentId);
    if (!dayCheck.ok) return { ok: false, status: 400, code: "DAY_UNAVAILABLE", reason: dayCheck.reason };

    const { schedule } = dayCheck;
    const reqMin = toMinutes(input.time), endMin = reqMin + input.durationMin;
    const startMin = toMinutes(schedule.workDayStart), closeMin = toMinutes(schedule.workDayEnd);
    if (reqMin < startMin || reqMin >= closeMin) {
        return { ok: false, status: 400, code: "OUTSIDE_HOURS", reason: `Clinic working hours are ${schedule.workDayStart} to ${schedule.workDayEnd}.` };
    }
    let closingWarning: string | undefined;
    if (endMin + (input.allowEndPastClosing ? 0 : schedule.bufferMin) > closeMin) {
        if (!input.allowEndPastClosing) return { ok: false, status: 400, code: "OUTSIDE_HOURS", reason: `Clinic working hours are ${schedule.workDayStart} to ${schedule.workDayEnd}.` };
        closingWarning = `Walk-in appointment ends after closing time (${schedule.workDayEnd}).`;
    }
    if (isOverlappingBreak(reqMin, endMin, schedule.breakStart, schedule.breakEnd)) {
        return { ok: false, status: 400, code: "BREAK_WINDOW", reason: "That slot overlaps the clinic break window." };
    }
    const startTime = parseKarachiDateTime(input.date, input.time);
    const endTime = new Date(startTime.getTime() + input.durationMin * 60000);
    if (input.isPublicChannel && violatesAdvanceNotice(startTime, new Date(), schedule.advanceNoticeMin)) {
        return { ok: false, status: 400, code: "ADVANCE_NOTICE", reason: `Bookings require at least ${schedule.advanceNoticeMin} minutes advance notice.` };
    }
    const db = input.tx || prisma;
    const padMs = schedule.bufferMin * 60_000;
    const conflict = await db.appointment.findFirst({
        where: { doctorId: input.doctorId, ...(input.excludeAppointmentId ? { id: { not: input.excludeAppointmentId } } : {}), status: { notIn: ["CANCELLED"] }, AND: [{ startTime: { lt: new Date(endTime.getTime() + padMs) } }, { endTime: { gt: new Date(startTime.getTime() - padMs) } }] },
        select: { id: true },
    });
    if (conflict) return { ok: false, status: 409, code: "DOUBLE_BOOKING", reason: "This time slot is already booked or overlaps with an existing appointment." };
    return { ok: true, doctorId: input.doctorId, startTime, endTime, closingWarning };
}
