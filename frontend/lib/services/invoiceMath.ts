export type DiscountType = "AMOUNT" | "PERCENT";

export interface InvoiceItemInput {
    treatmentId?: string | null;
    description: string;
    detail?: string | null;
    rate: number;
    quantity: number;
    discountValue?: number;
    discountType?: DiscountType;
    performedByDoctorId?: string | null;
}

export interface ComputedInvoiceItem extends InvoiceItemInput {
    discountValue: number;
    discountType: DiscountType;
    grossAmount: number;
    discountAmount: number;
    amount: number;
}

export interface ComputedInvoiceTotals {
    items: ComputedInvoiceItem[];
    subTotal: number;
    itemDiscount: number;
    extraDiscount: number;
    totalDiscount: number;
    effectiveDiscountPercent: number;
    grandTotal: number;
    paidAmount: number;
    dueAmount: number;
    advanceAmount: number;
    status: "UNPAID" | "PARTIAL" | "PAID";
}

export function computeDiscountAmount(
    baseAmount: number,
    discountValue: number,
    discountType: DiscountType
): number {
    const safeBase = Math.max(0, Math.round(baseAmount));
    const safeVal = Math.max(0, Number(discountValue) || 0);
    if (safeBase === 0 || safeVal === 0) return 0;
    if (discountType === "PERCENT") {
        const clampedPct = Math.min(100, safeVal);
        return Math.min(safeBase, Math.round((safeBase * clampedPct) / 100));
    }
    return Math.min(safeBase, Math.round(safeVal));
}

export function calculateInvoiceTotals(params: {
    items: InvoiceItemInput[];
    extraDiscountValue?: number;
    extraDiscountType?: DiscountType;
    payments?: Array<{ amount: number }>;
}): ComputedInvoiceTotals {
    const computedItems: ComputedInvoiceItem[] = params.items.map((item) => {
        const rate = Math.max(0, Math.round(Number(item.rate) || 0));
        const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
        const grossAmount = rate * quantity;
        const discountType: DiscountType = item.discountType === "PERCENT" ? "PERCENT" : "AMOUNT";
        const discountValue = Math.max(0, Math.round(Number(item.discountValue) || 0));
        const discountAmount = computeDiscountAmount(grossAmount, discountValue, discountType);
        const amount = Math.max(0, grossAmount - discountAmount);

        return {
            ...item,
            rate,
            quantity,
            discountType,
            discountValue,
            grossAmount,
            discountAmount,
            amount,
        };
    });

    const subTotal = computedItems.reduce((sum, i) => sum + i.grossAmount, 0);
    const itemDiscount = computedItems.reduce((sum, i) => sum + i.discountAmount, 0);
    const afterItemDiscount = Math.max(0, subTotal - itemDiscount);
    const extraDiscountType: DiscountType = params.extraDiscountType === "PERCENT" ? "PERCENT" : "AMOUNT";
    const extraDiscount = computeDiscountAmount(
        afterItemDiscount,
        params.extraDiscountValue || 0,
        extraDiscountType
    );

    const totalDiscount = Math.min(subTotal, itemDiscount + extraDiscount);
    const grandTotal = Math.max(0, subTotal - totalDiscount);
    const effectiveDiscountPercent =
        subTotal > 0 ? Number(((totalDiscount / subTotal) * 100).toFixed(2)) : 0;

    const paidAmount = (params.payments || []).reduce(
        (sum, p) => sum + Math.max(0, Math.round(Number(p.amount) || 0)),
        0
    );
    const dueAmount = Math.max(0, grandTotal - paidAmount);
    const advanceAmount = Math.max(0, paidAmount - grandTotal);

    const status: "UNPAID" | "PARTIAL" | "PAID" =
        grandTotal === 0 || dueAmount === 0
            ? "PAID"
            : paidAmount > 0
              ? "PARTIAL"
              : "UNPAID";

    return {
        items: computedItems,
        subTotal,
        itemDiscount,
        extraDiscount,
        totalDiscount,
        effectiveDiscountPercent,
        grandTotal,
        paidAmount,
        dueAmount,
        advanceAmount,
        status,
    };
}

export function checkStaffDiscountCap(params: {
    role: string;
    subTotal: number;
    totalDiscount: number;
    staffMaxDiscountPercent: number;
}): { allowed: boolean; maxAllowedPkr: number; effectivePercent: number } {
    const safeCap = Math.min(100, Math.max(0, Math.round(params.staffMaxDiscountPercent)));
    const maxAllowedPkr = Math.round((Math.max(0, params.subTotal) * safeCap) / 100);
    const effectivePercent =
        params.subTotal > 0 ? Number(((params.totalDiscount / params.subTotal) * 100).toFixed(2)) : 0;

    if (params.role === "ADMIN") {
        return { allowed: true, maxAllowedPkr: params.subTotal, effectivePercent };
    }
    if (params.totalDiscount <= 0) {
        return { allowed: true, maxAllowedPkr, effectivePercent: 0 };
    }
    return {
        allowed: params.totalDiscount <= maxAllowedPkr,
        maxAllowedPkr,
        effectivePercent,
    };
}

