"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkLoginLockout = checkLoginLockout;
exports.recordLoginFailure = recordLoginFailure;
exports.clearLoginFailures = clearLoginFailures;
const prisma_1 = __importDefault(require("./prisma"));
const MAX_EMAIL_FAILURES = 5;
const MAX_IP_FAILURES = 20;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
function getIdentifiers(email, ip) {
    return {
        emailKey: `email:${email.toLowerCase().trim()}`,
        ipKey: `ip:${ip.trim() || "unknown"}`,
    };
}
async function checkLoginLockout(email, ip) {
    const { emailKey, ipKey } = getIdentifiers(email, ip);
    const now = new Date();
    const attempts = await prisma_1.default.loginAttempt.findMany({
        where: { identifier: { in: [emailKey, ipKey] } },
    });
    let maxLockedUntil = null;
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
async function bumpFailure(identifier, threshold, now) {
    const existing = await prisma_1.default.loginAttempt.findUnique({ where: { identifier } });
    const isWindowExpired = !existing || now.getTime() - existing.lastFailedAt.getTime() > FAILURE_WINDOW_MS;
    const nextCount = isWindowExpired ? 1 : existing.failedCount + 1;
    const lockedUntil = nextCount >= threshold ? new Date(now.getTime() + LOCKOUT_DURATION_MS) : null;
    await prisma_1.default.loginAttempt.upsert({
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
async function recordLoginFailure(email, ip) {
    const { emailKey, ipKey } = getIdentifiers(email, ip);
    const now = new Date();
    const [emailLockedUntil, ipLockedUntil] = await Promise.all([
        bumpFailure(emailKey, MAX_EMAIL_FAILURES, now),
        bumpFailure(ipKey, MAX_IP_FAILURES, now),
    ]);
    const lockedUntil = emailLockedUntil && ipLockedUntil
        ? emailLockedUntil > ipLockedUntil
            ? emailLockedUntil
            : ipLockedUntil
        : emailLockedUntil || ipLockedUntil;
    if (lockedUntil && lockedUntil > now) {
        return {
            locked: true,
            retryAfterSeconds: Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000)),
        };
    }
    return { locked: false };
}
async function clearLoginFailures(email) {
    const emailKey = `email:${email.toLowerCase().trim()}`;
    await prisma_1.default.loginAttempt.deleteMany({
        where: { identifier: emailKey },
    });
}
//# sourceMappingURL=loginLockout.js.map