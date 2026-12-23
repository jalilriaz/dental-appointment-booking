import test from "node:test";
import assert from "node:assert/strict";
import { calculateInvoiceTotals, checkStaffDiscountCap } from "../invoiceMath";

test("multi-item Rate x Quantity with per-item and invoice discounts calculates exact totals", () => {
    const res = calculateInvoiceTotals({
        items: [
            { description: "Zirconia Crown", rate: 23000, quantity: 5, discountValue: 0, discountType: "AMOUNT" },
            { description: "Basic Scaling", rate: 2500, quantity: 1, discountValue: 10, discountType: "PERCENT" },
        ],
        extraDiscountValue: 2250,
        extraDiscountType: "AMOUNT",
        payments: [{ amount: 50000 }, { amount: 65000 }],
    });

    assert.equal(res.subTotal, 117500);
    assert.equal(res.itemDiscount, 250);
    assert.equal(res.extraDiscount, 2250);
    assert.equal(res.totalDiscount, 2500);
    assert.equal(res.grandTotal, 115000);
    assert.equal(res.paidAmount, 115000);
    assert.equal(res.dueAmount, 0);
    assert.equal(res.advanceAmount, 0);
    assert.equal(res.status, "PAID");
});

test("partial and overpayment compute Due, Advance, and PARTIAL/UNPAID status cleanly", () => {
    const partial = calculateInvoiceTotals({
        items: [{ description: "Implant", rate: 80000, quantity: 1 }],
        payments: [{ amount: 30000 }],
    });
    assert.equal(partial.dueAmount, 50000);
    assert.equal(partial.advanceAmount, 0);
    assert.equal(partial.status, "PARTIAL");

    const unpaid = calculateInvoiceTotals({
        items: [{ description: "Consultation", rate: 2000, quantity: 1 }],
        payments: [],
    });
    assert.equal(unpaid.dueAmount, 2000);
    assert.equal(unpaid.status, "UNPAID");

    const advance = calculateInvoiceTotals({
        items: [{ description: "Filling", rate: 5000, quantity: 1 }],
        payments: [{ amount: 6000 }],
    });
    assert.equal(advance.dueAmount, 0);
    assert.equal(advance.advanceAmount, 1000);
    assert.equal(advance.status, "PAID");
});

test("staff discount cap blocks excessive staff discounts and allows unlimited for ADMIN", () => {
    const staffOver = checkStaffDiscountCap({
        role: "STAFF",
        subTotal: 100000,
        totalDiscount: 15000,
        staffMaxDiscountPercent: 10,
    });
    assert.equal(staffOver.allowed, false);
    assert.equal(staffOver.maxAllowedPkr, 10000);

    const staffOk = checkStaffDiscountCap({
        role: "STAFF",
        subTotal: 100000,
        totalDiscount: 10000,
        staffMaxDiscountPercent: 10,
    });
    assert.equal(staffOk.allowed, true);

    const adminAny = checkStaffDiscountCap({
        role: "ADMIN",
        subTotal: 100000,
        totalDiscount: 50000,
        staffMaxDiscountPercent: 10,
    });
    assert.equal(adminAny.allowed, true);
});

