"use client";

import { formatPKR } from "@/lib/format";
import type { PopularTreatmentItem } from "./types";

export default function PopularTreatmentsCard({
    items,
    showRevenue,
}: {
    items: PopularTreatmentItem[];
    showRevenue: boolean;
}) {
    const totalBookings = items.reduce((sum, i) => sum + i.bookings, 0);
    const maxBookings = Math.max(1, ...items.map((i) => i.bookings));

    return (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                    <h2 className="text-base font-bold text-slate-900">Popular treatments</h2>
                    <p className="text-xs text-slate-500">Top procedures by bookings &amp; volume share</p>
                </div>
                {totalBookings > 0 && (
                    <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200/80 text-[11px] font-bold tabular-nums">
                        {totalBookings} total booking{totalBookings === 1 ? "" : "s"} across top {items.length}
                    </span>
                )}
            </div>

            {items.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-slate-500">
                    No treatment bookings yet.
                </div>
            ) : (
                <div className="divide-y divide-slate-100 pt-2">
                    {items.map((item, idx) => {
                        const barPct = Math.max(6, Math.round((item.bookings / maxBookings) * 100));
                        const sharePct = totalBookings > 0 ? Math.round((item.bookings / totalBookings) * 100) : 0;
                        const isTop = idx === 0;

                        return (
                            <div key={item.name} className="py-3.5 first:pt-3 last:pb-1 space-y-2">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span
                                            className={`size-6 rounded-lg border text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                                isTop
                                                    ? "bg-teal-600 text-white border-teal-600"
                                                    : "bg-slate-50 text-slate-700 border-slate-200/80"
                                            }`}
                                        >
                                            #{idx + 1}
                                        </span>
                                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                                            <span className="text-sm font-bold text-slate-900 truncate">
                                                {item.name}
                                            </span>
                                            {item.category && (
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold shrink-0">
                                                    {item.category}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 shrink-0 text-right tabular-nums">
                                        <span className="text-xs font-bold text-slate-700">
                                            {item.bookings} visit{item.bookings === 1 ? "" : "s"}{" "}
                                            <span className="font-semibold text-slate-400">({sharePct}%)</span>
                                        </span>
                                        {showRevenue && item.revenue !== null && (
                                            <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/70 text-[11px] font-bold">
                                                {formatPKR(item.revenue)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            isTop ? "bg-teal-600" : "bg-teal-500/80"
                                        }`}
                                        style={{ width: `${barPct}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
