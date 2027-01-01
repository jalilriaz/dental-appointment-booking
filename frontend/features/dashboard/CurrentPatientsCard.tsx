"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import PersonAddAlt1Outlined from "@mui/icons-material/PersonAddAlt1Outlined";
import { Pagination, SearchInput } from "@/components/admin/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { APPOINTMENT_STATUS_LIST } from "@/lib/constants/status";
import { getKarachiDateKey } from "@/lib/format";
import PatientQueueTable from "./PatientQueueTable";
import QueueDateFilter from "./QueueDateFilter";
import type { DashboardQueueAppointment } from "./types";

interface CurrentPatientsCardProps {
    role: "ADMIN" | "STAFF";
    appointments: DashboardQueueAppointment[];
    busyId: string | null;
    onStatusChange: (aptId: string, nextStatus: string) => void;
    onCheckout: (apt: DashboardQueueAppointment) => void;
    onReschedule: (apt: DashboardQueueAppointment) => void;
    onExtend: (apt: DashboardQueueAppointment) => void;
    onRequestCancel: (apt: DashboardQueueAppointment) => void;
    onAddPatientClick?: () => void;
}

export default function CurrentPatientsCard({
    role,
    appointments,
    busyId,
    onStatusChange,
    onCheckout,
    onReschedule,
    onExtend,
    onRequestCancel,
    onAddPatientClick,
}: CurrentPatientsCardProps) {
    const todayKey = getKarachiDateKey(new Date());
    const [dateFilter, setDateFilter] = useState<string>(todayKey);
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const pageSize = 6;

    const isToday = dateFilter === todayKey;

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return appointments.filter((a) => {
            if (dateFilter && dateFilter !== "ALL" && a.dateKey !== dateFilter) return false;
            if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
            if (!q) return true;
            return (
                (a.patient?.name || "").toLowerCase().includes(q) ||
                (a.patient?.phone || "").toLowerCase().includes(q) ||
                a.treatment.name.toLowerCase().includes(q)
            );
        });
    }, [appointments, dateFilter, statusFilter, search]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    return (
        <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-[#F0ECE3] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-[#111111]">
                            {isToday ? "Today's patients" : "Current patients"}
                        </h2>
                        <p className="text-xs text-[#666666]">
                            {filtered.length} appointment{filtered.length === 1 ? "" : "s"} shown
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <SearchInput
                            value={search}
                            onChange={(v) => { setSearch(v); setPage(1); }}
                            placeholder="Search name, phone, service..."
                            className="w-full sm:w-52"
                        />
                        {onAddPatientClick ? (
                            <button
                                type="button"
                                onClick={onAddPatientClick}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer"
                            >
                                <PersonAddAlt1Outlined sx={{ fontSize: 15 }} />
                                <span>Add patient</span>
                            </button>
                        ) : (
                            <Link
                                href={`/${role === "ADMIN" ? "admin" : "staff"}/walk-in`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold"
                            >
                                <PersonAddAlt1Outlined sx={{ fontSize: 15 }} />
                                <span>Add patient</span>
                            </Link>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="w-full sm:w-52">
                        <Select
                            value={statusFilter}
                            onValueChange={(v) => { setStatusFilter(v); setPage(1); }}
                        >
                            <SelectTrigger size="sm" className="w-full h-9 bg-[#FAFAF9] border-[#E7E2D8] text-xs font-semibold">
                                <SelectValue placeholder="All statuses" />
                            </SelectTrigger>
                            <SelectContent position="popper" side="bottom" align="start" className="max-h-72 min-w-[var(--radix-select-trigger-width)]">
                                <SelectItem value="ALL" className="text-xs">All statuses</SelectItem>
                                {APPOINTMENT_STATUS_LIST.map((s) => (
                                    <SelectItem key={s.value} value={s.value} className="text-xs">
                                        {s.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <QueueDateFilter
                        dateFilter={dateFilter}
                        todayKey={todayKey}
                        onChange={(v) => { setDateFilter(v); setPage(1); }}
                    />
                </div>
            </div>

            <PatientQueueTable
                appointments={paged}
                role={role}
                busyId={busyId}
                onStatusChange={onStatusChange}
                onCheckout={onCheckout}
                onReschedule={onReschedule}
                onExtend={onExtend}
                onRequestCancel={onRequestCancel}
            />

            <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={filtered.length}
                pageSize={pageSize}
                onPageChange={setPage}
            />
        </div>
    );
}
