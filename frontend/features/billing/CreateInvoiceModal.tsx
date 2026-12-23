"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchApi } from "@/lib/api-client";
import { formatPKR } from "@/lib/utils";
import { ALL_PAYMENT_METHODS, type PaymentMethodValue } from "@/lib/constants/payment-methods";
import {
    calculateInvoiceTotals,
    checkStaffDiscountCap,
    type DiscountType,
} from "@/lib/services/invoiceMath";
import type { InvoiceRecord } from "./types";

interface TreatmentOpt {
    id: string;
    name: string;
    price: number;
}

interface DoctorOpt {
    id: string;
    name: string;
    specialty?: string;
}

interface DraftLineItem {
    key: string;
    treatmentId: string;
    description: string;
    detail: string;
    rate: string;
    quantity: string;
    discountValue: string;
    discountType: DiscountType;
    performedByDoctorId: string;
}

interface DraftPaymentRow {
    key: string;
    method: PaymentMethodValue;
    amount: string;
    notes: string;
}

export interface CreateInvoiceModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    patient: {
        id: string;
        name: string;
        phone?: string | null;
        patientCode?: number | null;
    };
    appointmentContext?: {
        id: string;
        treatmentId?: string;
        treatmentName?: string;
        price?: number;
        doctorId?: string | null;
    } | null;
    availableTreatments?: TreatmentOpt[];
    isAdmin?: boolean;
    onCreated: (invoice: InvoiceRecord, shouldPrint: boolean) => void;
}

const makeKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export default function CreateInvoiceModal({
    open,
    onOpenChange,
    patient,
    appointmentContext,
    availableTreatments,
    isAdmin = false,
    onCreated,
}: CreateInvoiceModalProps) {
    const [treatments, setTreatments] = useState<TreatmentOpt[]>(availableTreatments || []);
    const [doctors, setDoctors] = useState<DoctorOpt[]>([]);
    const [staffMaxDiscountPercent, setStaffMaxDiscountPercent] = useState<number>(10);
    const [submitting, setSubmitting] = useState(false);

    const [items, setItems] = useState<DraftLineItem[]>([]);
    const [extraDiscountValue, setExtraDiscountValue] = useState("0");
    const [extraDiscountType, setExtraDiscountType] = useState<DiscountType>("AMOUNT");
    const [payments, setPayments] = useState<DraftPaymentRow[]>([]);
    const [paymentAutoSync, setPaymentAutoSync] = useState(true);
    const [notes, setNotes] = useState("");

    // Track modal session so parent re-renders never wipe out draft items while open
    const initializedSessionRef = useRef<string | null>(null);
    const scrollBodyRef = useRef<HTMLDivElement>(null);

    const sessionId = open ? `${patient.id}:${appointmentContext?.id || "standalone"}` : null;

    useEffect(() => {
        if (!open) {
            initializedSessionRef.current = null;
            return;
        }
        if (initializedSessionRef.current === sessionId) return;
        initializedSessionRef.current = sessionId;

        if (!availableTreatments || availableTreatments.length === 0) {
            fetchApi("/api/treatments?scope=desk")
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => {
                    if (Array.isArray(d?.treatments)) setTreatments(d.treatments);
                })
                .catch(() => {});
        } else {
            setTreatments(availableTreatments);
        }

        fetchApi("/api/doctors")
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                const list = Array.isArray(d?.doctors) ? d.doctors : Array.isArray(d) ? d : [];
                setDoctors(list);
            })
            .catch(() => {});

        fetch("/api/settings/rules")
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (typeof d?.rules?.staffMaxDiscountPercent === "number") {
                    setStaffMaxDiscountPercent(d.rules.staffMaxDiscountPercent);
                }
            })
            .catch(() => {});

        const initialRate = appointmentContext?.price !== undefined ? Number(appointmentContext.price) || 0 : 0;
        const initialRow: DraftLineItem = {
            key: makeKey(),
            treatmentId: appointmentContext?.treatmentId || "",
            description: appointmentContext?.treatmentName || "",
            detail: "",
            rate: initialRate > 0 ? String(initialRate) : "",
            quantity: "1",
            discountValue: "0",
            discountType: "AMOUNT",
            performedByDoctorId: appointmentContext?.doctorId || "",
        };
        setItems([initialRow]);
        setExtraDiscountValue("0");
        setExtraDiscountType("AMOUNT");
        setPaymentAutoSync(true);
        setPayments([
            {
                key: makeKey(),
                method: "CASH",
                amount: initialRate > 0 ? String(initialRate) : "",
                notes: "",
            },
        ]);
        setNotes("");
    }, [open, sessionId, appointmentContext, availableTreatments]);

    // Compute subtotal, discounts, and grand total across ALL line items
    const lineTotals = useMemo(() => {
        return calculateInvoiceTotals({
            items: items.map((i) => ({
                treatmentId: i.treatmentId || null,
                description: i.description,
                detail: i.detail || null,
                rate: Number(i.rate) || 0,
                quantity: Math.max(1, Number(i.quantity) || 1),
                discountValue: Number(i.discountValue) || 0,
                discountType: i.discountType,
                performedByDoctorId: i.performedByDoctorId || null,
            })),
            extraDiscountValue: Number(extraDiscountValue) || 0,
            extraDiscountType,
            payments: [],
        });
    }, [items, extraDiscountValue, extraDiscountType]);

    // Automatically keep single payment row synced to cumulative Grand Total
    // whenever treatments are added, removed, changed, or discounted (unless user typed a custom partial/split amount)
    useEffect(() => {
        if (!open || !paymentAutoSync) return;
        setPayments((prev) => {
            if (prev.length !== 1) return prev;
            const nextAmount = lineTotals.grandTotal > 0 ? String(lineTotals.grandTotal) : "";
            if (prev[0].amount === nextAmount) return prev;
            return [{ ...prev[0], amount: nextAmount }];
        });
    }, [open, paymentAutoSync, lineTotals.grandTotal]);

    const totals = useMemo(() => {
        const paidAmount = payments.reduce(
            (sum, p) => sum + Math.max(0, Math.round(Number(p.amount) || 0)),
            0
        );
        const dueAmount = Math.max(0, lineTotals.grandTotal - paidAmount);
        const advanceAmount = Math.max(0, paidAmount - lineTotals.grandTotal);
        return {
            ...lineTotals,
            paidAmount,
            dueAmount,
            advanceAmount,
        };
    }, [lineTotals, payments]);

    const capCheck = useMemo(
        () =>
            checkStaffDiscountCap({
                role: isAdmin ? "ADMIN" : "STAFF",
                subTotal: totals.subTotal,
                totalDiscount: totals.totalDiscount,
                staffMaxDiscountPercent,
            }),
        [isAdmin, totals.subTotal, totals.totalDiscount, staffMaxDiscountPercent]
    );

    const updateItem = (key: string, patch: Partial<DraftLineItem>) => {
        setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
    };

    const handleProcedurePick = (key: string, treatmentId: string) => {
        const found = treatments.find((t) => t.id === treatmentId);
        if (found) {
            updateItem(key, {
                treatmentId: found.id,
                description: found.name,
                rate: String(found.price),
            });
        } else {
            updateItem(key, { treatmentId: "" });
        }
    };

    const addItemRow = () => {
        setItems((prev) => [
            ...prev,
            {
                key: makeKey(),
                treatmentId: "",
                description: "",
                detail: "",
                rate: "",
                quantity: "1",
                discountValue: "0",
                discountType: "AMOUNT",
                performedByDoctorId: appointmentContext?.doctorId || doctors[0]?.id || "",
            },
        ]);
    };

    const removeItemRow = (key: string) => {
        setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.key !== key) : prev));
    };

    const addPaymentRow = () => {
        setPaymentAutoSync(false);
        const remaining = Math.max(0, totals.grandTotal - totals.paidAmount);
        setPayments((prev) => [
            ...prev,
            {
                key: makeKey(),
                method: prev.some((p) => p.method === "CASH") ? "BANK_TRANSFER" : "CASH",
                amount: remaining > 0 ? String(remaining) : "",
                notes: "",
            },
        ]);
    };

    const updatePayment = (key: string, patch: Partial<DraftPaymentRow>) => {
        if (patch.amount !== undefined) {
            setPaymentAutoSync(false);
        }
        setPayments((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    };

    const removePaymentRow = (key: string) => {
        setPaymentAutoSync(false);
        setPayments((prev) => prev.filter((p) => p.key !== key));
    };

    const fillFullBalance = () => {
        setPaymentAutoSync(true);
        setPayments([
            {
                key: makeKey(),
                method: payments[0]?.method || "CASH",
                amount: totals.grandTotal > 0 ? String(totals.grandTotal) : "",
                notes: "",
            },
        ]);
    };

    const handleSubmit = async (shouldPrint: boolean) => {
        const validItems = items.filter((i) => i.description.trim().length > 0);
        if (validItems.length === 0) {
            toast.error("Please select or enter at least one procedure/item.");
            return;
        }
        if (!capCheck.allowed) {
            toast.error(
                `Staff discounts are capped at ${staffMaxDiscountPercent}% (max ${formatPKR(capCheck.maxAllowedPkr)}).`
            );
            return;
        }

        const validPayments = payments
            .filter((p) => Number(p.amount) > 0)
            .map((p) => ({
                amount: Math.round(Number(p.amount)),
                method: p.method,
                notes: p.notes.trim() || undefined,
            }));

        setSubmitting(true);
        try {
            const res = await fetch("/api/invoices", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    appointmentId: appointmentContext?.id || undefined,
                    items: validItems.map((i) => ({
                        treatmentId: i.treatmentId || undefined,
                        description: i.description.trim(),
                        detail: i.detail.trim() || undefined,
                        rate: Math.max(0, Math.round(Number(i.rate) || 0)),
                        quantity: Math.max(1, Math.round(Number(i.quantity) || 1)),
                        discountValue: Math.max(0, Math.round(Number(i.discountValue) || 0)),
                        discountType: i.discountType,
                        performedByDoctorId: i.performedByDoctorId || undefined,
                    })),
                    extraDiscountValue: Math.max(0, Math.round(Number(extraDiscountValue) || 0)),
                    extraDiscountType,
                    payments: validPayments,
                    notes: notes.trim() || undefined,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.invoice) {
                throw new Error(data.error || "Failed to save invoice.");
            }
            toast.success(`Invoice #${data.invoice.invoiceNumber} saved successfully!`);
            onOpenChange(false);
            onCreated(data.invoice, shouldPrint);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save invoice.");
        } finally {
            setSubmitting(false);
        }
    };

    const namedItemsCount = items.filter((i) => i.description.trim().length > 0).length;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col overflow-hidden bg-white border-slate-200 text-slate-900 shadow-2xl p-0 gap-0">
                {/* Sticky Header */}
                <DialogHeader className="shrink-0 px-6 py-4 bg-slate-50 border-b border-slate-200 pr-14">
                    <DialogTitle className="flex items-center gap-2 text-lg font-black text-slate-900">
                        <ReceiptLongOutlinedIcon className="size-5 text-teal-600" />
                        <span>Create Invoice</span>
                        {patient.patientCode && (
                            <span className="text-xs font-mono font-bold bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded-full">
                                MR #{patient.patientCode}
                            </span>
                        )}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-600 font-medium">
                        Patient: <strong className="text-slate-900">{patient.name}</strong>
                        {patient.phone ? ` · ${patient.phone}` : ""}
                        {appointmentContext ? " · Linked to visit (will mark Completed)" : ""}
                    </DialogDescription>
                </DialogHeader>

                {/* Scrollable Body */}
                <div
                    ref={scrollBodyRef}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5 text-xs"
                >
                    {/* 1. Multi-Item Procedures Table */}
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                                Procedures &amp; Line Items ({items.length})
                            </h3>
                            <button
                                type="button"
                                onClick={addItemRow}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-bold cursor-pointer"
                            >
                                <AddOutlinedIcon sx={{ fontSize: 15 }} />
                                <span>Add Treatment</span>
                            </button>
                        </div>

                        <div className="space-y-2.5">
                            {items.map((item, index) => {
                                const computed = totals.items[index];
                                return (
                                    <div
                                        key={item.key}
                                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5"
                                    >
                                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                                            {/* Procedure dropdown */}
                                            <div className="sm:col-span-4 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">
                                                    Procedure #{index + 1}
                                                </label>
                                                <Select
                                                    value={item.treatmentId || "__custom__"}
                                                    onValueChange={(v) =>
                                                        handleProcedurePick(item.key, v === "__custom__" ? "" : v)
                                                    }
                                                >
                                                    <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                                                        <SelectValue placeholder="Custom / Select procedure..." />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="__custom__" className="text-xs">
                                                            Custom / Select procedure...
                                                        </SelectItem>
                                                        {treatments.map((t) => (
                                                            <SelectItem key={t.id} value={t.id} className="text-xs">
                                                                {t.name} ({formatPKR(t.price)})
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            {/* Description */}
                                            <div className="sm:col-span-4 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">
                                                    Description *
                                                </label>
                                                <input
                                                    type="text"
                                                    value={item.description}
                                                    onChange={(e) => updateItem(item.key, { description: e.target.value })}
                                                    placeholder="e.g. Zirconia Crown"
                                                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-teal-500"
                                                />
                                            </div>

                                            {/* Performed By Doctor */}
                                            <div className="sm:col-span-4 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">
                                                    Performed By Doctor
                                                </label>
                                                <Select
                                                    value={item.performedByDoctorId || "__none__"}
                                                    onValueChange={(v) =>
                                                        updateItem(item.key, {
                                                            performedByDoctorId: v === "__none__" ? "" : v,
                                                        })
                                                    }
                                                >
                                                    <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                                                        <SelectValue placeholder="Clinic / Unassigned" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="__none__" className="text-xs">
                                                            Clinic / Unassigned
                                                        </SelectItem>
                                                        {doctors.map((d) => (
                                                            <SelectItem key={d.id} value={d.id} className="text-xs">
                                                                {d.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                                            {/* Optional tooth/clinical detail */}
                                            <div className="col-span-2 sm:col-span-4 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-500">
                                                    Teeth / Clinical Detail (Optional)
                                                </label>
                                                <input
                                                    type="text"
                                                    value={item.detail}
                                                    onChange={(e) => updateItem(item.key, { detail: e.target.value })}
                                                    placeholder="e.g. Upper teeth #11–15"
                                                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                                                />
                                            </div>

                                            {/* Rate */}
                                            <div className="sm:col-span-2 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">Rate (Rs.)</label>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={item.rate}
                                                    onChange={(e) => updateItem(item.key, { rate: e.target.value })}
                                                    placeholder="0"
                                                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-500"
                                                />
                                            </div>

                                            {/* Quantity */}
                                            <div className="sm:col-span-1 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">Qty</label>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={100}
                                                    value={item.quantity}
                                                    onChange={(e) => updateItem(item.key, { quantity: e.target.value })}
                                                    className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-center text-slate-900 focus:outline-none focus:border-teal-500"
                                                />
                                            </div>

                                            {/* Per-item discount */}
                                            <div className="col-span-2 sm:col-span-3 space-y-1">
                                                <label className="text-[10.5px] font-bold text-slate-600">Item Discount</label>
                                                <div className="flex gap-1">
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={item.discountValue}
                                                        onChange={(e) =>
                                                            updateItem(item.key, { discountValue: e.target.value })
                                                        }
                                                        className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-500"
                                                    />
                                                    <Select
                                                        value={item.discountType}
                                                        onValueChange={(v) =>
                                                            updateItem(item.key, {
                                                                discountType: v as DiscountType,
                                                            })
                                                        }
                                                    >
                                                        <SelectTrigger size="sm" className="h-9 w-20 bg-white text-[11px] px-2.5 shrink-0">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="AMOUNT" className="text-xs">Rs.</SelectItem>
                                                            <SelectItem value="PERCENT" className="text-xs">%</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                            </div>

                                            {/* Line Net Amount + Delete */}
                                            <div className="col-span-2 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2 h-9">
                                                <div className="text-right">
                                                    <span className="text-[10px] text-slate-400 block leading-none">Line Total</span>
                                                    <span className="font-black text-slate-900 text-xs">
                                                        {formatPKR(computed?.amount || 0)}
                                                    </span>
                                                </div>
                                                {items.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeItemRow(item.key)}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                                        title="Remove item"
                                                    >
                                                        <DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={addItemRow}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-teal-300 bg-teal-50/40 hover:bg-teal-50 text-teal-800 font-bold text-[11px] cursor-pointer"
                            >
                                <AddOutlinedIcon sx={{ fontSize: 14 }} />
                                <span>Add another treatment to this receipt</span>
                            </button>
                        </div>
                    </div>

                    {/* 2. Split Payments + Invoice Totals */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-slate-200">
                        {/* Left: Split Payments & Note */}
                        <div className="lg:col-span-7 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                    <PaymentsOutlinedIcon sx={{ fontSize: 15 }} className="text-teal-600" />
                                    <span>Payments Received (Split Supported)</span>
                                </h3>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={fillFullBalance}
                                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                                    >
                                        Pay Full ({formatPKR(totals.grandTotal)})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={addPaymentRow}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] font-bold cursor-pointer"
                                    >
                                        <AddOutlinedIcon sx={{ fontSize: 14 }} />
                                        <span>Add Split Payment</span>
                                    </button>
                                </div>
                            </div>

                            {payments.length === 0 ? (
                                <p className="text-[11px] text-slate-500 p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50">
                                    No payment added — invoice will be saved as <strong>Unpaid (Due)</strong>.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {payments.map((p) => (
                                        <div
                                            key={p.key}
                                            className="grid grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2"
                                        >
                                            <div className="col-span-4">
                                                <Select
                                                    value={p.method}
                                                    onValueChange={(v) =>
                                                        updatePayment(p.key, {
                                                            method: v as PaymentMethodValue,
                                                        })
                                                    }
                                                >
                                                    <SelectTrigger size="sm" className="h-8 bg-white text-xs px-2.5">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {ALL_PAYMENT_METHODS.map((m) => (
                                                            <SelectItem key={m.value} value={m.value} className="text-xs">
                                                                {m.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <input
                                                type="number"
                                                min={0}
                                                value={p.amount}
                                                onChange={(e) => updatePayment(p.key, { amount: e.target.value })}
                                                placeholder="Amount (Rs.)"
                                                className="col-span-4 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                            />
                                            <input
                                                type="text"
                                                value={p.notes}
                                                onChange={(e) => updatePayment(p.key, { notes: e.target.value })}
                                                placeholder="Ref / note"
                                                className="col-span-3 h-8 px-2 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => removePaymentRow(p.key)}
                                                className="col-span-1 flex items-center justify-center p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                                title="Remove payment"
                                            >
                                                <DeleteOutlineOutlinedIcon sx={{ fontSize: 16 }} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="space-y-1 pt-1">
                                <label className="text-[11px] font-bold text-slate-700">Invoice Note (Optional)</label>
                                <textarea
                                    rows={2}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="e.g. Lab shade A2, balance due on crown cementation visit..."
                                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-teal-500 resize-none"
                                />
                            </div>
                        </div>

                        {/* Right: Extra Discount & Totals Card */}
                        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
                            <div className="space-y-1 pb-2 border-b border-slate-200">
                                <label className="text-[11px] font-bold text-slate-700">
                                    Additional Invoice Discount
                                </label>
                                <div className="flex gap-1.5">
                                    <input
                                        type="number"
                                        min={0}
                                        value={extraDiscountValue}
                                        onChange={(e) => setExtraDiscountValue(e.target.value)}
                                        className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                    />
                                    <Select
                                        value={extraDiscountType}
                                        onValueChange={(v) => setExtraDiscountType(v as DiscountType)}
                                    >
                                        <SelectTrigger size="sm" className="h-9 w-22 bg-white text-xs shrink-0">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="AMOUNT" className="text-xs">Rs.</SelectItem>
                                            <SelectItem value="PERCENT" className="text-xs">%</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                {!isAdmin && (
                                    <p className="text-[10.5px] text-slate-500">
                                        Staff discount cap: <strong>{staffMaxDiscountPercent}%</strong> (max{" "}
                                        {formatPKR(capCheck.maxAllowedPkr)})
                                    </p>
                                )}
                            </div>

                            {!capCheck.allowed && (
                                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                                    <WarningAmberOutlinedIcon sx={{ fontSize: 16 }} className="shrink-0 mt-0.5 text-rose-600" />
                                    <span>
                                        Discount ({capCheck.effectivePercent}%) exceeds the {staffMaxDiscountPercent}% Staff limit. Reduce discount or ask Admin to approve.
                                    </span>
                                </div>
                            )}

                            <div className="space-y-1.5 text-xs">
                                <div className="flex justify-between text-slate-600">
                                    <span>Sub-Total ({namedItemsCount || items.length} item{(namedItemsCount || items.length) > 1 ? "s" : ""})</span>
                                    <span className="font-bold text-slate-900">{formatPKR(totals.subTotal)}</span>
                                </div>
                                {totals.totalDiscount > 0 && (
                                    <div className="flex justify-between text-rose-700">
                                        <span>Total Discount ({totals.effectiveDiscountPercent}%)</span>
                                        <span className="font-bold">− {formatPKR(totals.totalDiscount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-black text-slate-950">
                                    <span>Grand Total</span>
                                    <span>{formatPKR(totals.grandTotal)}</span>
                                </div>
                                <div className="flex justify-between font-bold text-teal-700">
                                    <span>Total Paid Now</span>
                                    <span>{formatPKR(totals.paidAmount)}</span>
                                </div>
                                <div className="flex justify-between font-extrabold text-rose-700">
                                    <span>Balance Due</span>
                                    <span>{formatPKR(totals.dueAmount)}</span>
                                </div>
                                {totals.advanceAmount > 0 && (
                                    <div className="flex justify-between font-extrabold text-emerald-700">
                                        <span>Advance Credit</span>
                                        <span>{formatPKR(totals.advanceAmount)}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sticky Footer (Always Visible) */}
                <DialogFooter className="shrink-0 px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="text-xs font-bold text-slate-700 flex items-center gap-3 flex-wrap">
                        <span>
                            Grand Total:{" "}
                            <strong className="text-slate-950">{formatPKR(totals.grandTotal)}</strong>
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="text-teal-700">
                            Paid: <strong>{formatPKR(totals.paidAmount)}</strong>
                        </span>
                        {totals.dueAmount > 0 && (
                            <>
                                <span className="text-slate-300">|</span>
                                <span className="text-rose-700">
                                    Due: <strong>{formatPKR(totals.dueAmount)}</strong>
                                </span>
                            </>
                        )}
                    </div>
                    <div className="flex items-center justify-end flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={submitting}
                            onClick={() => onOpenChange(false)}
                            className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs h-9 cursor-pointer"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={submitting || !capCheck.allowed}
                            onClick={() => handleSubmit(false)}
                            className="border-teal-300 text-teal-800 bg-teal-50/70 hover:bg-teal-100 text-xs font-bold h-9 px-4 cursor-pointer"
                        >
                            {submitting ? "Saving..." : "Save Invoice"}
                        </Button>
                        <Button
                            type="button"
                            disabled={submitting || !capCheck.allowed}
                            onClick={() => handleSubmit(true)}
                            className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold h-9 px-5 gap-1.5 cursor-pointer"
                        >
                            <PrintOutlinedIcon sx={{ fontSize: 16 }} />
                            <span>{submitting ? "Saving..." : "Save & Print Payment Receipt"}</span>
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
