import type { Prisma } from "@/src/generated/client";
import { checkStaffDiscountCap } from "@/lib/services/invoiceMath";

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
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"money:" + patientId}))`;
}

/**
 * Non-admins may not agree a total further below list price than the configured cap.
 * `approvedDiscount` is a discount already stored on the visit, which they may keep.
 */
export async function assertWithinStaffDiscountCap(
    tx: Prisma.TransactionClient,
    params: { role: string; listPrice: number; agreedTotal: number; approvedDiscount?: number }
) {
    const totalDiscount = params.listPrice - params.agreedTotal;
    if (params.role === "ADMIN" || totalDiscount <= (params.approvedDiscount ?? 0)) return;

    const settings = await tx.systemSettings.findUnique({
        where: { id: "settings" },
        select: { staffMaxDiscountPercent: true },
    });
    const staffMaxDiscountPercent = settings?.staffMaxDiscountPercent ?? 10;
    const result = checkStaffDiscountCap({ role: params.role, subTotal: params.listPrice, totalDiscount, staffMaxDiscountPercent });
    if (!result.allowed) {
        throw new MoneyRuleError(`Discount is above your ${staffMaxDiscountPercent}% limit. Ask an administrator.`, 403);
    }
}
