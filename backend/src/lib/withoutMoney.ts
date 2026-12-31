// Doctors see clinical work, never fees or payments
const MONEY_KEYS = new Set([
    'price', 'discount', 'amountPaid', 'plannedFee', 'totalCost', 'totalPaid', 'remainingDue',
    'financialStatus', 'payments', 'cost',
]);

/** A copy of the data with every money field removed, at any depth. */
export function withoutMoney<T>(value: T): T {
    if (Array.isArray(value)) return value.map((v) => withoutMoney(v)) as T;
    if (!value || typeof value !== 'object' || value instanceof Date) return value;
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
        if (MONEY_KEYS.has(key)) continue;
        // The legacy plan status doubles as a payment flag
        out[key] = key === 'status' && v === 'FULLY_PAID' ? 'COMPLETED' : withoutMoney(v);
    }
    return out as T;
}
