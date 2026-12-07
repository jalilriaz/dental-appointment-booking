"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isOverlappingBreak = isOverlappingBreak;
exports.hasBufferCollision = hasBufferCollision;
exports.violatesAdvanceNotice = violatesAdvanceNotice;
exports.exceedsMaxBookingHorizon = exceedsMaxBookingHorizon;
exports.violatesCancellationCutoff = violatesCancellationCutoff;
const timezone_1 = require("./timezone");
function toMinutes(hhmm) {
    if (!/^\d{2}:\d{2}$/.test(hhmm))
        return null;
    const [h, m] = hhmm.split(":").map(Number);
    if (h < 0 || h > 23 || m < 0 || m > 59)
        return null;
    return h * 60 + m;
}
function isOverlappingBreak(slotStartMin, slotEndMin, breakStart, breakEnd) {
    if (!breakStart || !breakEnd)
        return false;
    const bStart = toMinutes(breakStart);
    const bEnd = toMinutes(breakEnd);
    if (bStart === null || bEnd === null || bStart >= bEnd)
        return false;
    return slotStartMin < bEnd && slotEndMin > bStart;
}
function hasBufferCollision(slotStart, slotEnd, existingAppts, bufferMin) {
    const padMs = Math.max(0, bufferMin) * 60_000;
    return existingAppts.some((apt) => {
        const blockedStart = apt.startTime.getTime() - padMs;
        const blockedEnd = apt.endTime.getTime() + padMs;
        return slotStart.getTime() < blockedEnd && slotEnd.getTime() > blockedStart;
    });
}
function violatesAdvanceNotice(slotStart, now, advanceNoticeMin) {
    if (advanceNoticeMin <= 0)
        return false;
    return slotStart.getTime() < now.getTime() + advanceNoticeMin * 60_000;
}
function exceedsMaxBookingHorizon(targetDateStr, maxBookingDaysAhead) {
    if (maxBookingDaysAhead <= 0)
        return false;
    const todayStr = (0, timezone_1.getKarachiTodayStr)();
    const target = new Date(`${targetDateStr}T12:00:00Z`);
    const today = new Date(`${todayStr}T12:00:00Z`);
    const diffDays = Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
    return diffDays > maxBookingDaysAhead;
}
function violatesCancellationCutoff(appointmentStart, now, cancellationCutoffHours) {
    if (cancellationCutoffHours <= 0)
        return false;
    return appointmentStart.getTime() - now.getTime() < cancellationCutoffHours * 60 * 60 * 1000;
}
//# sourceMappingURL=bookingRules.js.map