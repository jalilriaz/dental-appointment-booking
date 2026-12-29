"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/shared";
import { DatePicker } from "@/components/ui/date-picker";
import { formatKarachiTime, formatPKR } from "@/lib/format";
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

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">
                            Cash drawer transactions ({preview.cashTransactions.length})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                            Itemized CASH payments, refunds, and expenses included in {preview.dateKey} expected cash
                        </p>
                    </div>
                </div>
                {preview.cashTransactions.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                        No cash drawer transactions recorded for {preview.dateKey}.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                                <tr>
                                    <th className="px-4 py-2.5">Time</th>
                                    <th className="px-4 py-2.5">Type</th>
                                    <th className="px-4 py-2.5">Details</th>
                                    <th className="px-4 py-2.5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {preview.cashTransactions.map((tx) => (
                                    <tr key={tx.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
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
                                            <span className="font-semibold text-slate-900">{tx.label}</span>
                                            {tx.sublabel && (
                                                <span className="block text-[11px] text-slate-500">{tx.sublabel}</span>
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
        </div>
    );
}
