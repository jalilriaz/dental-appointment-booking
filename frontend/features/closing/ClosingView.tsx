"use client";

import { useState } from "react";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import { PageHeader } from "@/components/admin/shared";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatKarachiTime, formatPKR, getKarachiDateKey } from "@/lib/format";
import DailyClosingForm from "./DailyClosingForm";
import ClosingHistoryPanel from "./ClosingHistoryPanel";
import type { ClosingAggregateRow, ClosingDailyRow, ClosingPreviewData, DaysNotClosedItem } from "./types";

interface ClosingViewProps {
    role: "ADMIN" | "STAFF";
    initialPreview: ClosingPreviewData;
    initialDaily?: ClosingDailyRow[];
    initialAggregated?: ClosingAggregateRow[];
    initialDaysNotClosed?: DaysNotClosedItem[];
}

export default function ClosingView({
    role,
    initialPreview,
    initialDaily = [],
    initialAggregated = [],
    initialDaysNotClosed = [],
}: ClosingViewProps) {
    const isAdmin = role === "ADMIN";
    const [dateKey, setDateKey] = useState(initialPreview.dateKey);
    const [preview, setPreview] = useState<ClosingPreviewData>(initialPreview);
    const [view, setView] = useState<"daily" | "monthly" | "yearly">("daily");
    const [daily, setDaily] = useState<ClosingDailyRow[]>(initialDaily);
    const [aggregated, setAggregated] = useState<ClosingAggregateRow[]>(initialAggregated);
    const [daysNotClosed, setDaysNotClosed] = useState<DaysNotClosedItem[]>(initialDaysNotClosed);

    // Front-desk petty cash modal state
    const [pettyOpen, setPettyOpen] = useState(false);
    const [pettyTitle, setPettyTitle] = useState("");
    const [pettyCategory, setPettyCategory] = useState<"SUPPLIES" | "MAINTENANCE" | "UTILITIES" | "OTHER">("SUPPLIES");
    const [pettyAmount, setPettyAmount] = useState("");
    const [pettyVendor, setPettyVendor] = useState("");
    const [pettyNotes, setPettyNotes] = useState("");
    const [pettySaving, setPettySaving] = useState(false);

    const todayKey = getKarachiDateKey(new Date());
    const canLogPettyCash = dateKey === todayKey && preview.closing?.status !== "APPROVED";

    const loadDatePreview = async (targetDate: string) => {
        setDateKey(targetDate);
        const res = await fetch(`/api/closing/submit?date=${encodeURIComponent(targetDate)}`);
        if (res.ok) setPreview(await res.json());
    };

    const loadHistory = async (targetView: "daily" | "monthly" | "yearly") => {
        setView(targetView);
        if (!isAdmin) return;
        const res = await fetch(`/api/closing?view=${targetView}`);
        if (res.ok) {
            const data = await res.json();
            setDaily(data.daily || []);
            setAggregated(data.aggregated || []);
            setDaysNotClosed(data.daysNotClosed || []);
        }
    };

    const refreshAll = async () => {
        await loadDatePreview(dateKey);
        if (isAdmin) await loadHistory(view);
    };

    const handlePettySubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = Math.round(Number(pettyAmount) || 0);
        if (!pettyTitle.trim() || amount <= 0) {
            toast.error("Enter a description and valid cash amount.");
            return;
        }
        setPettySaving(true);
        try {
            const res = await fetch("/api/closing/petty-cash", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: pettyTitle.trim(),
                    category: pettyCategory,
                    amount,
                    vendor: pettyVendor.trim() || null,
                    notes: pettyNotes.trim() || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to record petty cash outlay");
            toast.success("Petty cash outlay recorded & deducted from expected cash");
            setPettyOpen(false);
            setPettyTitle("");
            setPettyAmount("");
            setPettyVendor("");
            setPettyNotes("");
            await refreshAll();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to record petty cash");
        } finally {
            setPettySaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Daily cash closing"
                subtitle={isAdmin ? "Reconcile cash drawer, approve closings, and review closing history" : "Submit end-of-shift counted cash for admin approval"}
                actions={
                    <DatePicker
                        value={dateKey}
                        onChange={(val) => val && loadDatePreview(val)}
                        compact
                        align="end"
                        allowClear={false}
                        headerLabel="Select closing date"
                        className="min-w-[165px]"
                    />
                }
            />

            <DailyClosingForm role={role} preview={preview} onUpdated={refreshAll} />

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#F0ECE3] flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-[#111111]">
                            Cash drawer transactions ({preview.cashTransactions.length})
                        </h3>
                        <p className="text-[11px] text-[#666666]">
                            Itemized CASH payments, refunds, and expenses included in {preview.dateKey} expected cash
                        </p>
                    </div>
                    {canLogPettyCash && (
                        <button
                            type="button"
                            onClick={() => setPettyOpen(true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#8A5E00] border border-[#EADBC1] text-xs font-semibold cursor-pointer"
                        >
                            <AddOutlined sx={{ fontSize: 15 }} />
                            <span>Record Petty Cash Outlay</span>
                        </button>
                    )}
                </div>
                {preview.cashTransactions.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#666666]">
                        No cash drawer transactions recorded for {preview.dateKey}.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#666666] font-semibold">
                                <tr>
                                    <th className="px-4 py-2.5">Time</th>
                                    <th className="px-4 py-2.5">Type</th>
                                    <th className="px-4 py-2.5">Details</th>
                                    <th className="px-4 py-2.5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0ECE3]">
                                {preview.cashTransactions.map((tx) => (
                                    <tr key={tx.id} className="hover:bg-[#FAFAF9]">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-[#525252]">
                                            {formatKarachiTime(tx.date)}
                                        </td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                                    tx.kind === "PAYMENT"
                                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                        : tx.kind === "REFUND"
                                                          ? "bg-amber-50 text-amber-800 border-amber-200"
                                                          : "bg-rose-50 text-rose-700 border-rose-200"
                                                }`}
                                            >
                                                {tx.kind === "PAYMENT" ? "Cash In" : tx.kind === "REFUND" ? "Refund" : "Expense"}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <span className="font-semibold text-[#111111]">{tx.label}</span>
                                            {tx.sublabel && (
                                                <span className="block text-[11px] text-[#666666]">{tx.sublabel}</span>
                                            )}
                                        </td>
                                        <td
                                            className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${
                                                tx.kind === "PAYMENT" ? "text-emerald-700" : "text-rose-700"
                                            }`}
                                        >
                                            {tx.kind === "PAYMENT" ? "+ " : "− "}
                                            {formatPKR(tx.amount)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {isAdmin && (
                <ClosingHistoryPanel
                    view={view}
                    onViewChange={loadHistory}
                    daily={daily}
                    aggregated={aggregated}
                    daysNotClosed={daysNotClosed}
                    onSelectDate={loadDatePreview}
                />
            )}

            <Dialog open={pettyOpen} onOpenChange={setPettyOpen}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold text-[#111111]">
                            Record Front-Desk Petty Cash Outlay
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handlePettySubmit} className="space-y-3 text-xs">
                        <div>
                            <label className="font-bold text-[#404040] block mb-1">Description *</label>
                            <input
                                required
                                value={pettyTitle}
                                onChange={(e) => setPettyTitle(e.target.value)}
                                placeholder="e.g. Lab courier rider / Clinic water bottles"
                                className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="font-bold text-[#404040] block mb-1">Category</label>
                                <select
                                    value={pettyCategory}
                                    onChange={(e) => setPettyCategory(e.target.value as typeof pettyCategory)}
                                    className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8] bg-white"
                                >
                                    <option value="SUPPLIES">Supplies</option>
                                    <option value="MAINTENANCE">Maintenance</option>
                                    <option value="UTILITIES">Utilities</option>
                                    <option value="OTHER">Other</option>
                                </select>
                            </div>
                            <div>
                                <label className="font-bold text-[#404040] block mb-1">Cash Amount (PKR) *</label>
                                <input
                                    required
                                    type="number"
                                    min={1}
                                    max={100000}
                                    value={pettyAmount}
                                    onChange={(e) => setPettyAmount(e.target.value)}
                                    placeholder="e.g. 500"
                                    className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="font-bold text-[#404040] block mb-1">Vendor / Payee (optional)</label>
                            <input
                                value={pettyVendor}
                                onChange={(e) => setPettyVendor(e.target.value)}
                                placeholder="Supplier or rider name"
                                className="w-full px-3 py-2 rounded-xl border border-[#E7E2D8]"
                            />
                        </div>
                        <div>
                            <label className="font-bold text-[#404040] block mb-1">Note (optional)</label>
                            <textarea
                                rows={2}
                                value={pettyNotes}
                                onChange={(e) => setPettyNotes(e.target.value)}
                                className="w-full p-2.5 rounded-xl border border-[#E7E2D8]"
                            />
                        </div>
                        <DialogFooter>
                            <button
                                type="button"
                                onClick={() => setPettyOpen(false)}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={pettySaving}
                                className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                            >
                                {pettySaving ? "Saving..." : "Record Cash Outlay"}
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
