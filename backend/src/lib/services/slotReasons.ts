import { violatesAdvanceNotice } from "../bookingRules";

export type SlotReasonCode =
    | "BOOKED"
    | "ENDS_AFTER_CLOSING"
    | "BREAK"
    | "BUFFER"
    | "PAST"
    | "ADVANCE_NOTICE"
    | "HOLIDAY"
    | "LEAVE";

export const toKarachiMin = (d: Date): number => {
    const parts = d.toLocaleTimeString("en-GB", { timeZone: "Asia/Karachi", hour12: false, hour: "2-digit", minute: "2-digit" }).split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
};

export const fmtKarachi12 = (d: Date): string =>
    d.toLocaleTimeString("en-US", { timeZone: "Asia/Karachi", hour: "numeric", minute: "2-digit", hour12: true });

export function classifySlot(input: {
    slotStart: Date;
    slotEnd: Date;
    now: Date;
    isInternal: boolean;
    advanceNoticeMin: number;
    bufferMin: number;
    existing: { startTime: Date; endTime: Date }[];
}): { available: true } | { available: false; reasonCode: SlotReasonCode; reasonLabel: string } {
    if (input.slotStart.getTime() <= input.now.getTime()) {
        return { available: false, reasonCode: "PAST", reasonLabel: input.isInternal ? "Past" : "Not available" };
    }
    if (!input.isInternal && violatesAdvanceNotice(input.slotStart, input.now, input.advanceNoticeMin)) {
        return { available: false, reasonCode: "ADVANCE_NOTICE", reasonLabel: "Not available" };
    }
    const direct = input.existing.find((a) => input.slotStart < a.endTime && input.slotEnd > a.startTime);
    if (direct) {
        return {
            available: false,
            reasonCode: "BOOKED",
            reasonLabel: input.isInternal ? `Booked ${fmtKarachi12(direct.startTime)}–${fmtKarachi12(direct.endTime)}` : "Not available",
        };
    }
    if (input.bufferMin > 0) {
        const pad = input.bufferMin * 60_000;
        const buf = input.existing.find((a) => input.slotStart.getTime() < a.endTime.getTime() + pad && input.slotEnd.getTime() > a.startTime.getTime() - pad);
        if (buf) {
            return { available: false, reasonCode: "BUFFER", reasonLabel: input.isInternal ? "Buffer" : "Not available" };
        }
    }
    return { available: true };
}

export function isPackedCandidate(
    min: number,
    workStartMin: number,
    breakEnd: string | null | undefined,
    existingEndMins: Set<number>,
    isLastPossible: boolean
): boolean {
    if (isLastPossible || min === workStartMin || min % 30 === 0) return true;
    if (existingEndMins.has(min)) return true;
    if (breakEnd) {
        const [bh, bm] = breakEnd.split(":").map(Number);
        if (min === bh * 60 + bm) return true;
    }
    return false;
}
