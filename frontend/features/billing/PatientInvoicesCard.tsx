"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import { formatDate, formatPKR } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ALL_PAYMENT_METHODS, type PaymentMethodValue } from "@/lib/constants/payment-methods";
import type { InvoiceRecord } from "./types";

interface PatientInvoicesCardProps {
    patientId: string;
    refreshKey?: number;
    onCreateClick: () => void;
    onPrintInvoice: (invoice: InvoiceRecord, autoPrint?: boolean) => void;
    onPaymentAdded?: () => void;
}

export default function PatientInvoicesCard({
    patientId,
    refreshKey = 0,
    onCreateClick,
    onPrintInvoice,
    onPaymentAdded,
}: PatientInvoicesCardProps) {
    const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [payingInvoice, setPayingInvoice] = useState<InvoiceRecord | null>(null);
    const [payAmount, setPayAmount] = useState("");
    const [payMethod, setPayMethod] = useState<PaymentMethodValue>("CASH");
    const [savingPay, setSavingPay] = useState(false);

    const loadInvoices = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(`/api/invoices?patientId=${encodeURIComponent(patientId)}`);
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.invoices)) setInvoices(data.invoices);
        } catch {
            // Keep silent on transient error
        } finally {
            setLoading(false);
        }
    }, [patientId]);

    useEffect(() => {
        loadInvoices();
    }, [loadInvoices, refreshKey]);

    const handleCollectDue = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!payingInvoice) return;
        const amt = Math.round(Number(payAmount) || 0);
        if (amt <= 0) {
            toast.error("Enter a valid payment amount.");
            return;
        }
        setSavingPay(true);
        try {
            const res = await fetch(`/api/invoices/${payingInvoice.id}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ payments: [{ amount: amt, method: payMethod }] }),
            });
            const data = await res.json();
            if (!res.ok || !data.invoice) throw new Error(data.error || "Failed to record payment");
            toast.success(`Recorded ${formatPKR(amt)} for Invoice #${data.invoice.invoiceNumber}`);
            setPayingInvoice(null);
            await loadInvoices();
            onPaymentAdded?.();
            onPrintInvoice(data.invoice, false);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to record payment");
        } finally {
            setSavingPay(false);
        }
    };

    return (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-[#F0ECE3] flex flex-wrap items-center justify-between gap-2 bg-[#FAFAF9]/70">
                <div className="flex items-center gap-2">
                    <ReceiptLongOutlinedIcon sx={{ fontSize: 18 }} className="text-[#8A5E00]" />
                    <div>
                        <h3 className="text-sm font-extrabold text-[#111111]">
                            Itemized Invoices ({invoices.length})
                        </h3>
                        <p className="text-[11px] text-[#666666]">
                            Multi-procedure bills with quantities, split payments, and printable receipts
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onCreateClick}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold cursor-pointer"
                >
                    <AddOutlinedIcon sx={{ fontSize: 15 }} />
                    <span>Create Invoice</span>
                </button>
            </div>

            {loading ? (
                <div className="p-6 text-center text-xs text-[#737373]">Loading invoices...</div>
            ) : invoices.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#666666]">
                    No itemized invoices created for this patient yet.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#666666] font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Invoice #</th>
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Items</th>
                                <th className="px-4 py-2.5 text-right">Total</th>
                                <th className="px-4 py-2.5 text-right">Paid</th>
                                <th className="px-4 py-2.5 text-right">Due</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0ECE3]">
                            {invoices.map((inv) => (
                                <tr key={inv.id} className="hover:bg-[#FAFAF9]/70">
                                    <td className="px-4 py-2.5 font-mono font-bold text-[#111111]">
                                        #{inv.invoiceNumber}
                                    </td>
                                    <td className="px-4 py-2.5 whitespace-nowrap text-[#525252]">
                                        {formatDate(inv.createdAt, "short")}
                                    </td>
                                    <td className="px-4 py-2.5 text-[#262626] max-w-xs">
                                        {inv.items.map((it) => `${it.description} ×${it.quantity}`).join(", ")}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-bold text-[#111111] whitespace-nowrap">
                                        {formatPKR(inv.grandTotal)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-semibold text-[#8A5E00] whitespace-nowrap">
                                        {formatPKR(inv.paidAmount)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-bold text-rose-700 whitespace-nowrap">
                                        {inv.dueAmount > 0 ? formatPKR(inv.dueAmount) : "—"}
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                                inv.status === "PAID"
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                    : inv.status === "PARTIAL"
                                                      ? "bg-amber-50 text-amber-800 border-amber-200"
                                                      : "bg-rose-50 text-rose-700 border-rose-200"
                                            }`}
                                        >
                                            {inv.status}
                                        </span>
                                    </td>
                                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                                        {inv.dueAmount > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setPayingInvoice(inv);
                                                    setPayAmount(String(inv.dueAmount));
                                                    setPayMethod("CASH");
                                                }}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold cursor-pointer"
                                            >
                                                <PaymentsOutlinedIcon sx={{ fontSize: 13 }} />
                                                <span>Collect Due</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => onPrintInvoice(inv, false)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] text-[#404040] font-bold cursor-pointer"
                                        >
                                            <PrintOutlinedIcon sx={{ fontSize: 13 }} />
                                            <span>Receipt</span>
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Quick Collect Due Modal */}
            {payingInvoice && (
                <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleCollectDue}
                        className="bg-white rounded-2xl border border-[#E7E2D8] max-w-sm w-full p-5 space-y-3 text-xs shadow-2xl"
                    >
                        <h4 className="text-sm font-extrabold text-[#111111]">
                            Collect Due — Invoice #{payingInvoice.invoiceNumber}
                        </h4>
                        <p className="text-[#666666]">
                            Remaining balance: <strong className="text-rose-700">{formatPKR(payingInvoice.dueAmount)}</strong>
                        </p>
                        <div className="space-y-1">
                            <label className="font-bold text-[#404040] block">Payment Amount (Rs.)</label>
                            <input
                                type="number"
                                min={1}
                                required
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-[#D6D0C4] font-bold text-[#111111]"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="font-bold text-[#404040] block">Payment Method</label>
                            <Select value={payMethod} onValueChange={(v) => setPayMethod(v as PaymentMethodValue)}>
                                <SelectTrigger size="sm" className="h-9 bg-white text-xs">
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
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setPayingInvoice(null)}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] font-semibold text-[#525252] cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingPay}
                                className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold cursor-pointer disabled:opacity-50"
                            >
                                {savingPay ? "Saving..." : "Record Payment"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

