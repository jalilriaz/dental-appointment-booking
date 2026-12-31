import { Prisma } from '../generated/client';

/** A rule violation that should reach the user with its own HTTP status. */
export class MoneyRuleError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
    }
}

/** Window in which an identical money write is treated as a double submit. */
export const DUPLICATE_WINDOW_MS = 30_000;

/** Serializes money writes for one patient until the transaction ends. */
export async function lockPatientMoney(tx: Prisma.TransactionClient, patientId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'money:' + patientId}))`;
}

/** Non-admins may not agree a total further below list price than the configured cap. */
export async function assertWithinStaffDiscountCap(
    tx: Prisma.TransactionClient,
    role: string,
    listPrice: number,
    agreedTotal: number
) {
    if (role === 'ADMIN' || listPrice <= 0) return;
    const settings = await tx.systemSettings.findUnique({
        where: { id: 'settings' },
        select: { staffMaxDiscountPercent: true },
    });
    const cap = Math.min(100, Math.max(0, settings?.staffMaxDiscountPercent ?? 10));
    if (listPrice - agreedTotal > Math.round((listPrice * cap) / 100)) {
        throw new MoneyRuleError(`Discount is above your ${cap}% limit. Ask an administrator.`, 403);
    }
}
