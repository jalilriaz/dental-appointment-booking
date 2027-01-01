/** A walk-in is often typed in a few minutes after it started, so a short delay is allowed. */
const GRACE_MIN = 15;

export function isPastStartTime(startTime: Date, now: Date = new Date()): boolean {
    return startTime.getTime() < now.getTime() - GRACE_MIN * 60_000;
}
