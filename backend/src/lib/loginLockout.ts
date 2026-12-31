import prisma from "./prisma";

// Five tries per account from one address, so a stranger cannot lock the owner out from elsewhere.
// The account-wide ceiling still stops guessing spread across many addresses.
const MAX_EMAIL_FAILURES = 5;
const MAX_ACCOUNT_FAILURES = 50;
const MAX_IP_FAILURES = 20;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export interface LockoutStatus {
    locked: boolean;
    retryAfterSeconds?: number;
}

function getIdentifiers(email: string, ip: string) {
    const address = ip.trim() || "unknown";
    const emailKey = `email:${email.toLowerCase().trim()}`;
    return { emailKey: `${emailKey}|${address}`, accountKey: emailKey, ipKey: `ip:${address}` };
}

export async function checkLoginLockout(email: string, ip: string): Promise<LockoutStatus> {
    const { emailKey, accountKey, ipKey } = getIdentifiers(email, ip);
    const now = new Date();

    const attempts = await prisma.loginAttempt.findMany({
        where: { identifier: { in: [emailKey, accountKey, ipKey] } },
    });

    let maxLockedUntil: Date | null = null;
    for (const attempt of attempts) {
        if (attempt.lockedUntil && attempt.lockedUntil > now) {
            if (!maxLockedUntil || attempt.lockedUntil > maxLockedUntil) {
                maxLockedUntil = attempt.lockedUntil;
            }
        }
    }

    if (maxLockedUntil) {
        const retryAfterSeconds = Math.max(1, Math.ceil((maxLockedUntil.getTime() - now.getTime()) / 1000));
        return { locked: true, retryAfterSeconds };
    }

    return { locked: false };
}

async function bumpFailure(identifier: string, threshold: number, now: Date): Promise<Date | null> {
    const existing = await prisma.loginAttempt.findUnique({ where: { identifier } });
    const isWindowExpired =
        !existing || now.getTime() - existing.lastFailedAt.getTime() > FAILURE_WINDOW_MS;

    const nextCount = isWindowExpired ? 1 : existing.failedCount + 1;
    const lockedUntil = nextCount >= threshold ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null;

    await prisma.loginAttempt.upsert({
        where: { identifier },
        create: {
            identifier,
            failedCount: nextCount,
            lastFailedAt: now,
            lockedUntil,
        },
        update: {
            failedCount: nextCount,
            lastFailedAt: now,
            lockedUntil,
        },
    });

    return lockedUntil;
}

export async function recordLoginFailure(email: string, ip: string): Promise<LockoutStatus> {
    const { emailKey, accountKey, ipKey } = getIdentifiers(email, ip);
    const now = new Date();

    const results = await Promise.all([
        bumpFailure(emailKey, MAX_EMAIL_FAILURES, now),
        bumpFailure(accountKey, MAX_ACCOUNT_FAILURES, now),
        bumpFailure(ipKey, MAX_IP_FAILURES, now),
    ]);
    const lockedUntil = Math.max(...results.map((d) => d?.getTime() ?? 0));

    if (lockedUntil > now.getTime()) {
        return { locked: true, retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil - now.getTime()) / 1000)) };
    }

    return { locked: false };
}

export async function clearLoginFailures(email: string): Promise<void> {
    const emailKey = `email:${email.toLowerCase().trim()}`;
    await prisma.loginAttempt.deleteMany({
        where: { OR: [{ identifier: emailKey }, { identifier: { startsWith: `${emailKey}|` } }] },
    });
}
