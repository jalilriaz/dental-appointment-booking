"use client";

import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { formatPKR } from "@/lib/format";
import type { DoctorBreakdownItem } from "../types";

function formatCompactPKR(value: number): string {
    if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}k`;
    return String(value);
}

export default function DoctorPerformanceChart({ data }: { data: DoctorBreakdownItem[] }) {
    if (data.length === 0) {
        return (
            <div className="h-64 flex items-center justify-center text-xs text-[#666666]">
                No doctor revenue or patient activity in this period.
            </div>
        );
    }

    const chartData = data.map((d) => ({
        name: d.doctorName,
        netAfterLab: d.netAfterLab,
        labCosts: d.labCosts,
        uniquePatients: d.uniquePatients,
        completedVisits: d.completedVisits,
    }));

    return (
        <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickLine={false}
                    />
                    <YAxis
                        yAxisId="money"
                        tickFormatter={formatCompactPKR}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                    />
                    <YAxis
                        yAxisId="count"
                        orientation="right"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#0284C7" }}
                        axisLine={false}
                        tickLine={false}
                        width={32}
                    />
                    <Tooltip
                        contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #E2E8F0",
                            boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.08)",
                            fontSize: "12px",
                        }}
                        formatter={(value, name) => {
                            const num = Number(value ?? 0);
                            if (name === "Patients Treated" || name === "Completed Visits") {
                                return [num, String(name)];
                            }
                            return [formatPKR(num), String(name)];
                        }}
                    />
                    <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                    <Bar yAxisId="money" dataKey="netAfterLab" name="Net After Lab" fill="#CA8A04" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    <Bar yAxisId="money" dataKey="labCosts" name="Lab Costs" fill="#F59E0B" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    <Bar yAxisId="count" dataKey="uniquePatients" name="Patients Treated" fill="#0284C7" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
