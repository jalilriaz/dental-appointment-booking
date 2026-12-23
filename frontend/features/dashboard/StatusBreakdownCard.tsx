"use client";

import { PieChart, Pie, Cell, Tooltip } from "recharts";
import type { StatusDistribution } from "./types";

export default function StatusBreakdownCard({
    distribution,
}: {
    distribution: StatusDistribution;
}) {
    const total = distribution.total || 0;
    const slices = [
        { name: "Completed", value: distribution.completed, color: "#10b981" },
        { name: "Upcoming", value: distribution.upcoming, color: "#0d9488" },
        { name: "Cancelled", value: distribution.cancelled, color: "#f43f5e" },
        { name: "Missed", value: distribution.noShow, color: "#f59e0b" },
    ];
    const nonZero = slices.filter((s) => s.value > 0);

    return (
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 flex flex-col">
            <div className="pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">Appointment status breakdown</h2>
                <p className="text-xs text-slate-500">All recorded visits ({total})</p>
            </div>

            {nonZero.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-slate-500">
                    No appointments recorded yet.
                </div>
            ) : (
                <div className="flex-1 flex flex-col items-center gap-5 pt-4">
                    <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                        <PieChart width={160} height={160}>
                            <Pie
                                data={nonZero}
                                dataKey="value"
                                cx="50%"
                                cy="50%"
                                innerRadius={48}
                                outerRadius={70}
                                paddingAngle={3}
                                strokeWidth={0}
                                isAnimationActive={false}
                            >
                                {nonZero.map((entry) => (
                                    <Cell key={entry.name} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip
                                formatter={(val: unknown, name: unknown) => [Number(val) || 0, String(name || "")]}
                                contentStyle={{
                                    backgroundColor: "#ffffff",
                                    borderColor: "#e2e8f0",
                                    borderRadius: "10px",
                                    fontSize: "12px",
                                }}
                            />
                        </PieChart>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-xl font-bold text-slate-900 tabular-nums leading-none">
                                {total}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 mt-1">Total</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 w-full">
                        {slices.map((s) => {
                            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
                            return (
                                <div
                                    key={s.name}
                                    className="px-3 py-2.5 rounded-xl bg-slate-50/80 border border-slate-100 min-w-0"
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span
                                            className="size-2 rounded-full shrink-0"
                                            style={{ backgroundColor: s.color }}
                                        />
                                        <span className="text-[11px] font-semibold text-slate-600 truncate">
                                            {s.name}
                                        </span>
                                    </div>
                                    <div className="flex items-baseline justify-between gap-2 mt-1.5 tabular-nums">
                                        <span className="text-base font-bold text-slate-900 leading-none">
                                            {s.value}
                                        </span>
                                        <span className="text-[11px] font-medium text-slate-400">
                                            {pct}%
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
