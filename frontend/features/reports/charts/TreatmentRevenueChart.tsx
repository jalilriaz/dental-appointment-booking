"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPKR } from "@/lib/format";
import type { TreatmentRevenueRow } from "@/lib/data/financeReports";

function formatCompactPKR(value: number): string {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
    return String(value);
}

export default function TreatmentRevenueChart({ data }: { data: TreatmentRevenueRow[] }) {
    const top = data.slice(0, 7);
    if (top.length === 0) {
        return (
            <div className="h-56 flex items-center justify-center text-xs text-[#666666]">
                No treatment revenue recorded in this period.
            </div>
        );
    }

    return (
        <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis
                        type="number"
                        tickFormatter={formatCompactPKR}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                    />
                    <YAxis
                        type="category"
                        dataKey="treatmentName"
                        width={130}
                        tick={{ fontSize: 11, fill: "#334155", fontWeight: 500 }}
                        axisLine={false}
                        tickLine={false}
                    />
                    <Tooltip
                        contentStyle={{
                            borderRadius: "10px",
                            border: "1px solid #E2E8F0",
                            fontSize: "12px",
                        }}
                        formatter={(value, _name, item) => [
                            `${formatPKR(Number(value ?? 0))} (${item?.payload?.patientsCount ?? 0} patients)`,
                            "Revenue",
                        ]}
                    />
                    <Bar dataKey="revenue" fill="#8A5E00" radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
