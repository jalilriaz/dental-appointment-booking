// A login lasts until the clinic closes (8 PM Karachi, 15:00 UTC; no daylight saving).
// Signing in close to or after closing still gives an hour, for the daily closing.
const CLOSING_HOUR_UTC = 15;
const MINIMUM_MS = 60 * 60 * 1000;

export function sessionExpiresAt(now: Date = new Date()): Date {
    const closing = new Date(now);
    closing.setUTCHours(CLOSING_HOUR_UTC, 0, 0, 0);
    return new Date(Math.max(closing.getTime(), now.getTime() + MINIMUM_MS));
}
