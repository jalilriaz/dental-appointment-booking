"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatPKR } from "@/lib/format";
import type { ProfitReportData } from "../types";

const COLORS = ["#0D9488", "#0284C7", "#10B981", "#F59E0B", "#64748B", "#0F766E"];

export default function MethodDonutChart({
    data,
    netRevenue,
}: {
    data: ProfitReportData["methodBreakdown"];
    netRevenue: number;
}) {
    const active = data.filter((m) => m.payments > 0);
    if (active.length === 0) {
        return (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500">
                No payment method collections in this period.
            </div>
        );
    }

    return (
        <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative h-48 w-48 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={active}
                            dataKey="payments"
                            nameKey="label"
                            innerRadius={52}
                            outerRadius={76}
                            paddingAngle={2}
                        >
                            {active.map((entry, idx) => (
                                <Cell key={entry.method} fill={COLORS[idx % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={{
                                borderRadius: "10px",
                                border: "1px solid #E2E8F0",
                                fontSize: "12px",
                            }}
                            formatter={(value) => formatPKR(Number(value ?? 0))}
                        />
                    </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Net</span>
                    <span className="text-xs font-extrabold text-slate-900">{formatPKR(netRevenue)}</span>
                </div>
            </div>

            <div className="flex-1 w-full space-y-2 text-xs">
                {active.map((m, idx) => {
                    const totalPayments = active.reduce((s, r) => s + r.payments, 0);
                    const pct = totalPayments > 0 ? Math.round((m.payments / totalPayments) * 100) : 0;
                    return (
                        <div key={m.method} className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <span
                                    className="size-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                                />
                                <span className="font-medium text-slate-700 truncate">{m.label}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <span className="text-slate-400">{pct}%</span>
                                <span className="font-bold text-slate-900">{formatPKR(m.payments)}</span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
