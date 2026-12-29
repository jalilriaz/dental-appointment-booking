"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import RepeatOutlined from "@mui/icons-material/RepeatOutlined";
import NotificationsActiveOutlined from "@mui/icons-material/NotificationsActiveOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { StatCard, StatusBadge } from "@/components/admin/shared";
import { formatKarachiDate } from "@/lib/format";
import ServerPaginationBar from "./ServerPaginationBar";
import type {
    AppointmentReportData,
    AppointmentRowItem,
    PaginatedResult,
    RetentionOverdueItem,
    RetentionReportData,
} from "./types";

const APPOINTMENT_STATUS_OPTIONS = [
    { value: "all", label: "All Statuses" },
    { value: "SCHEDULED", label: "Scheduled" },
    { value: "CONFIRMED", label: "Confirmed" },
    { value: "ARRIVED", label: "Arrived" },
    { value: "IN_PROGRESS", label: "In Progress" },
    { value: "COMPLETED", label: "Completed" },
    { value: "CANCELLED", label: "Cancelled" },
    { value: "Not_Visited", label: "Missed" },
];

export function AppointmentReportTab({
    data,
    startDateKey,
    endDateKey,
    doctorId,
}: {
    data: AppointmentReportData;
    startDateKey: string;
    endDateKey: string;
    doctorId: string;
}) {
    const [apptsPage, setApptsPage] = useState<PaginatedResult<AppointmentRowItem>>(data.appointmentsPage);
    const [loading, setLoading] = useState(false);
    const [statusFilter, setStatusFilter] = useState("all");
    const [search, setSearch] = useState("");

    useEffect(() => {
        setApptsPage(data.appointmentsPage);
        setStatusFilter("all");
        setSearch("");
    }, [data]);

    const fetchPage = async (
        page: number,
        pageSize = apptsPage.pageSize,
        nextStatus = statusFilter,
        nextSearch = search
    ) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                type: "appointments",
                section: "appointments",
                start: startDateKey,
                end: endDateKey,
                doctorId,
                page: String(page),
                pageSize: String(pageSize),
            });
            if (nextStatus !== "all") params.set("status", nextStatus);
            if (nextSearch.trim()) params.set("search", nextSearch.trim());
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load appointments");
            setApptsPage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load appointments");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Total appointments ({data.total})</h3>
                    {data.statusCounts.map((s) => (
                        <div key={s.status} className="flex items-center justify-between text-xs py-1">
                            <StatusBadge status={s.status} />
                            <span className="font-bold text-slate-900">{s.count}</span>
                        </div>
                    ))}
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">By booking channel</h3>
                    {data.sourceCounts.map((s) => (
                        <div key={s.source} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                            <span className="text-slate-700 font-medium">{s.source}</span>
                            <span className="font-bold text-slate-900">{s.count}</span>
                        </div>
                    ))}
                </div>
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900">Top treatments</h3>
                    {data.topTreatments.map((t) => (
                        <div key={t.name} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                            <span className="text-slate-700 font-medium truncate pr-2">{t.name}</span>
                            <span className="font-bold text-slate-900">{t.count}</span>
                        </div>
                    ))}
                </div>
            </div>

            {data.doctorLoad.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Appointments &amp; unique patients by doctor</h3>
                        <p className="text-[11px] text-slate-500">Completed vs. missed/cancelled visits and distinct patients seen per doctor</p>
                    </div>
                    <div className="h-56 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.doctorLoad} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                                <XAxis dataKey="doctorName" tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
                                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} width={32} />
                                <Tooltip contentStyle={{ borderRadius: "10px", border: "1px solid #E2E8F0", fontSize: "12px" }} />
                                <Legend wrapperStyle={{ fontSize: "11px" }} />
                                <Bar dataKey="uniquePatients" name="Unique Patients" fill="#0284C7" radius={[4, 4, 0, 0]} maxBarSize={36} />
                                <Bar dataKey="completed" name="Completed Visits" fill="#0D9488" radius={[4, 4, 0, 0]} maxBarSize={36} />
                                <Bar dataKey="missedOrCancelled" name="Missed / Cancelled" fill="#F43F5E" radius={[4, 4, 0, 0]} maxBarSize={36} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-slate-900">Appointments ledger ({apptsPage.total})</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs no-print">
                        <div className="relative">
                            <SearchOutlined sx={{ fontSize: 15 }} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") void fetchPage(1, apptsPage.pageSize, statusFilter, search);
                                }}
                                placeholder="Search patient, treatment, doctor..."
                                className="h-8 w-52 rounded-xl border border-slate-200 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                            />
                        </div>
                        <select
                            aria-label="Filter by appointment status"
                            value={statusFilter}
                            onChange={(e) => {
                                const next = e.target.value;
                                setStatusFilter(next);
                                void fetchPage(1, apptsPage.pageSize, next, search);
                            }}
                            className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            {APPOINTMENT_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => fetchPage(1, apptsPage.pageSize, statusFilter, search)}
                            className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                            Filter
                        </button>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Patient</th>
                                <th className="px-4 py-3">Doctor</th>
                                <th className="px-4 py-3">Treatment</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {apptsPage.items.length === 0 ? (
                                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No appointments match this filter.</td></tr>
                            ) : apptsPage.items.map((a) => (
                                <tr key={a.id} className="hover:bg-slate-50/60">
                                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{formatKarachiDate(a.startTime, "medium")}</td>
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{a.patientName}</td>
                                    <td className="px-4 py-2.5 text-slate-700">{a.doctorName}</td>
                                    <td className="px-4 py-2.5 text-slate-700">{a.treatmentName}</td>
                                    <td className="px-4 py-2.5 text-slate-600">{a.bookedBy}</td>
                                    <td className="px-4 py-2.5"><StatusBadge status={a.status} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <ServerPaginationBar
                    page={apptsPage.page}
                    pageSize={apptsPage.pageSize}
                    total={apptsPage.total}
                    totalPages={apptsPage.totalPages}
                    loading={loading}
                    onPageChange={(p) => fetchPage(p)}
                    onPageSizeChange={(sz) => fetchPage(1, sz)}
                />
            </div>
        </div>
    );
}

export function RetentionReportTab({
    data,
    startDateKey,
    endDateKey,
}: {
    data: RetentionReportData;
    startDateKey: string;
    endDateKey: string;
}) {
    const [overduePage, setOverduePage] = useState<PaginatedResult<RetentionOverdueItem>>(data.overduePage);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setOverduePage(data.overduePage);
    }, [data]);

    const fetchPage = async (page: number, pageSize = overduePage.pageSize) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                type: "retention",
                section: "retention",
                start: startDateKey,
                end: endDateKey,
                page: String(page),
                pageSize: String(pageSize),
            });
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load retention rows");
            setOverduePage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load retention rows");
        } finally {
            setLoading(false);
        }
    };

    const cohortChartData = [
        { label: "Previous Cohort", count: data.previousCohortCount },
        { label: "Returned Patients", count: data.returnedCount },
        { label: "Current Period Patients", count: data.currentUniqueCount },
    ];

    return (
        <div className="space-y-5">
            <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 text-xs text-teal-900">
                <strong>Retention definition:</strong> Percentage of patients with a completed visit in the preceding equal period ({data.prevStartKey} to {data.prevEndKey}) who returned for a completed visit in {data.startDateKey} to {data.endDateKey}.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <StatCard label="Retention rate" value={data.retentionRate !== null ? `${data.retentionRate}%` : "—"} subtext="Returned vs previous period" icon={<RepeatOutlined sx={{ fontSize: 18 }} />} />
                <StatCard label="Previous cohort" value={data.previousCohortCount} subtext="Completed patients prior period" icon={<PeopleAltOutlined sx={{ fontSize: 18 }} />} />
                <StatCard label="Returned patients" value={data.returnedCount} subtext="Visited again this period" icon={<PeopleAltOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
                <StatCard label="Overdue for visit" value={overduePage.total} subtext="180+ days since last visit" icon={<NotificationsActiveOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Patient cohort comparison</h3>
                <div className="h-44 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={cohortChartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} axisLine={false} tickLine={false} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} width={32} />
                            <Tooltip contentStyle={{ borderRadius: "10px", border: "1px solid #E2E8F0", fontSize: "12px" }} />
                            <Bar dataKey="count" name="Patients" fill="#0D9488" radius={[6, 6, 0, 0]} maxBarSize={56} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">Last completed visit</th><th className="px-4 py-3">Procedure</th><th className="px-4 py-3 text-right">Days overdue</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {overduePage.items.length === 0 ? (
                                <tr><td colSpan={5} className="py-8 text-center text-slate-500">No patients currently 180+ days overdue.</td></tr>
                            ) : overduePage.items.map((r) => (
                                <tr key={r.patientId} className="hover:bg-slate-50/60">
                                    <td className="px-4 py-2.5"><Link href={`/admin/patients/${r.patientId}`} className="font-semibold text-teal-800 hover:underline">{r.patientName}</Link></td>
                                    <td className="px-4 py-2.5 text-slate-600">{r.phone || "—"}</td>
                                    <td className="px-4 py-2.5 text-slate-600">{formatKarachiDate(r.lastVisitDate, "medium")}</td>
                                    <td className="px-4 py-2.5 text-slate-800">{r.lastTreatment}</td>
                                    <td className="px-4 py-2.5 text-right font-bold text-amber-800">{r.daysSinceVisit}d</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <ServerPaginationBar
                    page={overduePage.page}
                    pageSize={overduePage.pageSize}
                    total={overduePage.total}
                    totalPages={overduePage.totalPages}
                    loading={loading}
                    onPageChange={(p) => fetchPage(p)}
                    onPageSizeChange={(sz) => fetchPage(1, sz)}
                />
            </div>
        </div>
    );
}
