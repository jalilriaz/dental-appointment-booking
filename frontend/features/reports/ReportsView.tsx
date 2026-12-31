"use client";

import { useState } from "react";
import { toast } from "sonner";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import PrintOutlined from "@mui/icons-material/PrintOutlined";
import { PageHeader } from "@/components/admin/shared";
import { DatePicker } from "@/components/ui/date-picker";
import { getKarachiDateKey } from "@/lib/format";
import { shiftDateKey } from "@/lib/karachi-date";
import ProfitOverviewTab from "./ProfitOverviewTab";
import AgingReportTab from "./AgingReportTab";
import { AppointmentReportTab, RetentionReportTab } from "./ClinicalReportsTab";
import type { ReportsBundle, ReportTabKey } from "./types";

const TABS: { key: ReportTabKey; label: string }[] = [
    { key: "profit", label: "Profit & refunds" },
    { key: "aging", label: "Balance aging" },
    { key: "appointments", label: "Appointments" },
    { key: "retention", label: "Patient retention" },
];

type PresetKey = "today" | "7d" | "30d" | "thisMonth" | "lastMonth";

function computePresetRange(preset: PresetKey): { start: string; end: string } {
    const todayKey = getKarachiDateKey(new Date());
    if (preset === "today") return { start: todayKey, end: todayKey };
    if (preset === "7d") return { start: shiftDateKey(todayKey, -7), end: todayKey };
    if (preset === "30d") return { start: shiftDateKey(todayKey, -30), end: todayKey };

    const [y, m] = todayKey.split("-").map(Number);
    if (preset === "thisMonth") {
        const start = `${y}-${String(m).padStart(2, "0")}-01`;
        return { start, end: todayKey };
    }
    // lastMonth
    const prevMonthDate = new Date(Date.UTC(y, m - 2, 1));
    const py = prevMonthDate.getUTCFullYear();
    const pm = prevMonthDate.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(py, pm, 0)).getUTCDate();
    return {
        start: `${py}-${String(pm).padStart(2, "0")}-01`,
        end: `${py}-${String(pm).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
    };
}

export default function ReportsView({ initialData }: { initialData: ReportsBundle }) {
    const [tab, setTab] = useState<ReportTabKey>("profit");
    const [start, setStart] = useState(initialData.profit.startDateKey);
    const [end, setEnd] = useState(initialData.profit.endDateKey);
    const [doctorId, setDoctorId] = useState<string>(initialData.profit.selectedDoctorId || "all");
    const [activePreset, setActivePreset] = useState<PresetKey | null>("30d");
    const [data, setData] = useState<ReportsBundle>(initialData);
    const [loading, setLoading] = useState(false);

    const refreshReports = async (nextStart = start, nextEnd = end, nextDoctorId = doctorId) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                start: nextStart,
                end: nextEnd,
                doctorId: nextDoctorId,
            });
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load report");
            setData(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to refresh report");
        } finally {
            setLoading(false);
        }
    };

    const applyPreset = (preset: PresetKey) => {
        const range = computePresetRange(preset);
        setActivePreset(preset);
        setStart(range.start);
        setEnd(range.end);
        void refreshReports(range.start, range.end, doctorId);
    };

    const handleDoctorChange = (nextDocId: string) => {
        setDoctorId(nextDocId);
        void refreshReports(start, end, nextDocId);
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Financial & practice reports"
                subtitle="Cash-basis profit, doctor patient volume, procedure mix, receivables aging, and appointments"
                actions={
                    <div className="flex flex-wrap items-center gap-2 no-print">
                        <a
                            href={`/api/reports/export?type=${tab}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&doctorId=${encodeURIComponent(doctorId)}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] text-xs font-semibold text-[#404040]"
                        >
                            <DownloadOutlined sx={{ fontSize: 15 }} />
                            <span>Export CSV</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer"
                        >
                            <PrintOutlined sx={{ fontSize: 15 }} />
                            <span>Print PDF</span>
                        </button>
                    </div>
                }
            />

            <div className="bg-white rounded-2xl border border-[#E7E2D8] p-3 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                        {TABS.map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setTab(t.key)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                                    tab === t.key
                                        ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]"
                                        : "text-[#525252] hover:bg-[#FAFAF9] border border-transparent"
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                            aria-label="Filter by doctor"
                            value={doctorId}
                            disabled={loading}
                            onChange={(e) => handleDoctorChange(e.target.value)}
                            className="h-9 rounded-xl border border-[#E7E2D8] bg-white px-3 text-xs font-semibold text-[#404040] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#CA8A04]/20/30"
                        >
                            <option value="all">All Doctors</option>
                            {data.profit.doctorsList.map((d) => (
                                <option key={d.id} value={d.id}>
                                    {d.name}
                                </option>
                            ))}
                        </select>
                        <DatePicker
                            value={start}
                            onChange={(v) => {
                                if (v) {
                                    setStart(v);
                                    setActivePreset(null);
                                }
                            }}
                            compact
                            allowClear={false}
                            headerLabel="Start date"
                        />
                        <span className="text-[#737373]">to</span>
                        <DatePicker
                            value={end}
                            onChange={(v) => {
                                if (v) {
                                    setEnd(v);
                                    setActivePreset(null);
                                }
                            }}
                            compact
                            allowClear={false}
                            align="end"
                            headerLabel="End date"
                        />
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => refreshReports(start, end, doctorId)}
                            className="h-9 px-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {loading ? "Loading..." : "Apply"}
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F0ECE3] text-[11px]">
                    <span className="text-[#666666] font-semibold mr-1">Quick range:</span>
                    {(
                        [
                            { key: "today", label: "Today" },
                            { key: "7d", label: "Last 7 days" },
                            { key: "30d", label: "Last 30 days" },
                            { key: "thisMonth", label: "This month" },
                            { key: "lastMonth", label: "Last month" },
                        ] as const
                    ).map((p) => (
                        <button
                            key={p.key}
                            type="button"
                            disabled={loading}
                            onClick={() => applyPreset(p.key)}
                            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                                activePreset === p.key
                                    ? "bg-[#0A0A0A] text-[#FFD700]"
                                    : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]"
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {tab === "profit" && (
                <ProfitOverviewTab
                    data={data.profit}
                    startDateKey={start}
                    endDateKey={end}
                    doctorId={doctorId}
                    onRefunded={() => refreshReports(start, end, doctorId)}
                />
            )}
            {tab === "aging" && <AgingReportTab data={data.aging} />}
            {tab === "appointments" && (
                <AppointmentReportTab
                    data={data.appointments}
                    startDateKey={start}
                    endDateKey={end}
                    doctorId={doctorId}
                />
            )}
            {tab === "retention" && (
                <RetentionReportTab data={data.retention} startDateKey={start} endDateKey={end} />
            )}
        </div>
    );
}
