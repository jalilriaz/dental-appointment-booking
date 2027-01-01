"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import { PageHeader, StatusBadge } from "@/components/admin/shared";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";
import { formatKarachiTime } from "@/lib/format";
import ServerPaginationBar from "@/features/reports/ServerPaginationBar";

export interface DoctorCalendarItem {
    id: string;
    dateKey: string;
    startTime: string;
    status: string;
    patientId: string;
    patientName: string;
    patientCode: number | null;
    treatmentName: string;
    durationMin: number;
}

type StatusTab = "ALL" | "UPCOMING" | "IN_PROGRESS" | "COMPLETED" | "MISSED";

export default function DoctorCalendarClient({ items }: { items: DoctorCalendarItem[] }) {
    const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((a) => {
            if (statusTab === "UPCOMING" && !["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED"].includes(a.status)) {
                return false;
            }
            if (statusTab === "IN_PROGRESS" && a.status !== "IN_PROGRESS") return false;
            if (statusTab === "COMPLETED" && a.status !== "COMPLETED") return false;
            if (statusTab === "MISSED" && !["CANCELLED", "Not_Visited"].includes(a.status)) return false;

            if (!q) return true;
            return (
                a.patientName.toLowerCase().includes(q) ||
                a.treatmentName.toLowerCase().includes(q) ||
                (a.patientCode ? String(a.patientCode).includes(q.replace(/^#/, "")) : false)
            );
        });
    }, [items, statusTab, search]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const grouped = useMemo(() => {
        const map = new Map<string, DoctorCalendarItem[]>();
        for (const apt of paged) {
            const list = map.get(apt.dateKey) || [];
            list.push(apt);
            map.set(apt.dateKey, list);
        }
        return Array.from(map.entries());
    }, [paged]);

    return (
        <div className="space-y-5">
            <LiveAppointmentsSync />
            <PageHeader
                title="My Calendar"
                subtitle="Your personal appointment schedule (last 7 days & upcoming)."
            />

            <div className="bg-white rounded-2xl border border-[#E7E2D8] p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5 text-xs">
                    {(
                        [
                            { key: "ALL", label: "All" },
                            { key: "UPCOMING", label: "Scheduled / Arrived" },
                            { key: "IN_PROGRESS", label: "In Chair" },
                            { key: "COMPLETED", label: "Completed" },
                            { key: "MISSED", label: "Missed / Cancelled" },
                        ] as const
                    ).map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => {
                                setStatusTab(t.key);
                                setPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition-colors ${
                                statusTab === t.key
                                    ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]"
                                    : "text-[#525252] hover:bg-[#FAFAF9] border border-transparent"
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="relative">
                    <SearchOutlined sx={{ fontSize: 15 }} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373]" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Search patient, #MRN, treatment..."
                        className="h-8 w-56 rounded-xl border border-[#E7E2D8] pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#CA8A04]/20/30"
                    />
                </div>
            </div>

            {grouped.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E7E2D8] p-8 text-center text-xs text-[#666666]">
                    No appointments match this filter.
                </div>
            ) : (
                <div className="space-y-4">
                    {grouped.map(([dateKey, dayItems]) => (
                        <div key={dateKey} className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                            <div className="px-5 py-3 bg-[#FAFAF9] border-b border-[#E7E2D8] flex items-center justify-between text-xs font-extrabold text-[#262626]">
                                <span>
                                    {new Date(`${dateKey}T12:00:00+05:00`).toLocaleDateString("en-US", {
                                        timeZone: "Asia/Karachi",
                                        weekday: "long",
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                    })}
                                </span>
                                <span className="text-[11px] font-semibold text-[#666666]">
                                    {dayItems.length} {dayItems.length === 1 ? "visit" : "visits"}
                                </span>
                            </div>
                            <div className="divide-y divide-[#F0ECE3]">
                                {dayItems.map((apt) => (
                                    <div key={apt.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-bold text-[#111111]">
                                                {formatKarachiTime(apt.startTime)}
                                            </span>
                                            <span className="text-slate-300">|</span>
                                            <span className="font-bold text-[#8A5E00]">{apt.patientName}</span>
                                            {apt.patientCode && (
                                                <span className="px-1.5 py-0.5 rounded bg-[#F5F3EE] text-[#525252] font-mono text-[10px] font-bold">
                                                    #{apt.patientCode}
                                                </span>
                                            )}
                                            <span className="text-[#666666]">
                                                {apt.treatmentName} ({apt.durationMin}m)
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <StatusBadge status={apt.status} />
                                            <Link
                                                href={`/doctor/patients/${apt.patientId}`}
                                                className="px-2.5 py-1 rounded-lg bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] hover:bg-[#FEF3C7] font-bold"
                                            >
                                                Open Chart
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                    <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                        <ServerPaginationBar
                            page={safePage}
                            pageSize={pageSize}
                            total={filtered.length}
                            totalPages={totalPages}
                            onPageChange={setPage}
                            onPageSizeChange={(sz) => {
                                setPageSize(sz);
                                setPage(1);
                            }}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
