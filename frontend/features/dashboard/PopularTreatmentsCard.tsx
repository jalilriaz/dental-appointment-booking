"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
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

    return (
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                    <h2 className="text-base font-bold text-slate-900">Popular treatments</h2>
                    <p className="text-xs text-slate-500">Top procedures by bookings</p>
                </div>
                {totalBookings > 0 && (
                    <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200/80 text-[11px] font-bold">
                        {totalBookings} total booking{totalBookings === 1 ? "" : "s"} across top {items.length}
                    </span>
                )}
            </div>

            {items.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                    No treatment bookings yet.
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-center">
                    <div className="lg:col-span-8 h-56 sm:h-64 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={items} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis
                                    dataKey="name"
                                    tick={{ fill: "#475569", fontSize: 11, fontWeight: 500 }}
                                    axisLine={false}
                                    tickLine={false}
                                    interval={0}
                                    tickFormatter={(v: string) => (v.length > 20 ? `${v.slice(0, 18)}…` : v)}
                                />
                                <YAxis
                                    tick={{ fill: "#64748b", fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                    allowDecimals={false}
                                />
                                <Tooltip
                                    formatter={(val: unknown) => [`${Number(val) || 0} bookings`, "Volume"]}
                                    contentStyle={{
                                        backgroundColor: "#fff",
                                        borderColor: "#e2e8f0",
                                        borderRadius: "12px",
                                        fontSize: "12px",
                                        boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                                    }}
                                />
                                <Bar
                                    dataKey="bookings"
                                    fill="#0d9488"
                                    radius={[8, 8, 0, 0]}
                                    maxBarSize={72}
                                    isAnimationActive={false}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="lg:col-span-4 lg:border-l lg:border-slate-100 lg:pl-6 divide-y divide-slate-100 text-xs min-w-0">
                        {items.map((item, idx) => (
                            <div key={item.name} className="py-2.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="size-5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 text-[10px] font-bold flex items-center justify-center shrink-0">
                                        {idx + 1}
                                    </span>
                                    <span className="font-semibold text-slate-800 truncate">{item.name}</span>
                                </div>
                                <span className="text-slate-600 font-medium whitespace-nowrap">
                                    {item.bookings} visit{item.bookings === 1 ? "" : "s"}
                                    {showRevenue && item.revenue !== null ? ` · ${formatPKR(item.revenue)}` : ""}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
