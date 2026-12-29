"use client";

import {
    Area,
    Bar,
    CartesianGrid,
    ComposedChart,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { formatPKR } from "@/lib/format";
import type { DailyCashflowPoint } from "@/lib/data/financeReports";

function formatCompactPKR(value: number): string {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
    return String(value);
}

export default function CashflowTrendChart({ data }: { data: DailyCashflowPoint[] }) {
    const hasActivity = data.some((d) => d.payments > 0 || d.refunds > 0 || d.labCosts > 0 || d.expenses > 0);

    if (!hasActivity) {
        return (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                No cashflow activity recorded in this date range.
            </div>
        );
    }

    const chartData = data.map((d) => ({
        ...d,
        deductions: d.refunds + d.labCosts + d.expenses,
    }));

    return (
        <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                        <linearGradient id="paymentsFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0D9488" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickLine={false}
                        minTickGap={18}
                    />
                    <YAxis
                        tickFormatter={formatCompactPKR}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                    />
                    <Tooltip
                        contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #E2E8F0",
                            boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.08)",
                            fontSize: "12px",
                        }}
                        formatter={(value, name) => [formatPKR(Number(value ?? 0)), String(name)]}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                    <Area
                        type="monotone"
                        dataKey="payments"
                        name="Payments Received"
                        stroke="#0D9488"
                        strokeWidth={2}
                        fill="url(#paymentsFill)"
                    />
                    <Bar
                        dataKey="deductions"
                        name="Lab + Expenses + Refunds"
                        fill="#F43F5E"
                        opacity={0.75}
                        radius={[4, 4, 0, 0]}
                        barSize={14}
                    />
                </ComposedChart>
            </ResponsiveContainer>
        </div>
    );
}
