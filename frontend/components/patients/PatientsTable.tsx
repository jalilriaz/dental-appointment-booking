"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
    SearchOutlined,
    PhoneOutlined,
    WhatsApp,
    ChevronLeftOutlined,
    ChevronRightOutlined,
    CalendarMonthOutlined,
    PersonOutlineOutlined,
    AutoAwesomeOutlined,
    MedicalServicesOutlined,
    BadgeOutlined,
    FilterListOutlined,
    ClearOutlined,
    AddOutlined,
    VisibilityOutlined,
    CheckCircleOutlineOutlined,
    PeopleAltOutlined,
} from "@mui/icons-material";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatPKR } from "@/lib/utils";
import PatientHistoryDialog from "@/components/shared/PatientHistoryDialog";
import MedicalAlertBanner, { isDiabeticAlert } from "@/components/shared/MedicalAlertBanner";
import RegisterPatientDialog from "@/components/admin/RegisterPatientDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface PatientRow {
    id: string;
    patientCode?: number | null;
    name: string | null;
    email: string | null;
    phone: string | null;
    gender?: string | null;
    dateOfBirth?: string | null;
    medicalAlerts?: string | null;
    address?: string | null;
    createdAt: string;
    appointmentCount: number;
    lastAppointment: {
        startTime: string;
        treatmentName?: string;
        status?: string;
    } | null;
    activePlan?: {
        id: string;
        treatmentName: string;
        totalSessions: number;
        totalCost: number;
        clinicalStatus: string;
        financialStatus: string;
    } | null;
}

type FilterMode = "ALL" | "ACTIVE_PLANS" | "WITH_VISITS";
type SortOption = "NAME_ASC" | "NAME_DESC" | "RECENT_VISIT" | "MOST_VISITS" | "CODE_ASC";

export default function PatientsTable({
    patients,
    baseRoute = "/staff",
}: {
    patients: PatientRow[];
    baseRoute?: "/staff" | "/admin";
}) {
    // ─── Patient Record State (Dynamic Updates) ───
    const [records, setRecords] = useState<PatientRow[]>(patients);
    useEffect(() => {
        setRecords(patients);
    }, [patients]);

    // ─── Filter & Search State ───
    const [searchQuery, setSearchQuery] = useState("");
    const [filterMode, setFilterMode] = useState<FilterMode>("ALL");
    const [sortBy, setSortBy] = useState<SortOption>("RECENT_VISIT");
    const [page, setPage] = useState(1);
    const perPage = 10;

    // ─── Patient Dialogs State ───
    const [dossierPatientId, setDossierPatientId] = useState<string | null>(null);
    const [isRegisterOpen, setIsRegisterOpen] = useState(false);

    // ─── Telemetry KPI Metrics ───
    const kpiMetrics = useMemo(() => {
        const total = records.length;
        const activePlans = records.filter((p) => Boolean(p.activePlan)).length;
        const withVisits = records.filter((p) => p.appointmentCount > 0).length;

        return { total, activePlans, withVisits };
    }, [records]);

    // ─── Age Helper ───
    const getAge = (dob: string | null | undefined) => {
        if (!dob) return null;
        const diffMs = Date.now() - new Date(dob).getTime();
        const ageDate = new Date(diffMs);
        return Math.abs(ageDate.getUTCFullYear() - 1970);
    };

    // ─── Filtering & Sorting Pipeline ───
    const filteredPatients = useMemo(() => {
        return records
            .filter((p) => {
                // Quick Category Filters
                if (filterMode === "ACTIVE_PLANS" && !p.activePlan) return false;
                if (filterMode === "WITH_VISITS" && p.appointmentCount === 0) return false;

                // Search Query Matching
                if (!searchQuery.trim()) return true;
                const query = searchQuery.toLowerCase().trim();

                const nameMatch = (p.name || "").toLowerCase().includes(query);
                const phoneMatch = (p.phone || "").toLowerCase().includes(query);
                const emailMatch = (p.email || "").toLowerCase().includes(query);
                const codeMatch = p.patientCode ? String(p.patientCode).includes(query) : false;
                const planMatch = (p.activePlan?.treatmentName || "").toLowerCase().includes(query);
                const alertMatch = (p.medicalAlerts || "").toLowerCase().includes(query);

                return nameMatch || phoneMatch || emailMatch || codeMatch || planMatch || alertMatch;
            })
            .sort((a, b) => {
                switch (sortBy) {
                    case "NAME_ASC":
                        return (a.name || "").localeCompare(b.name || "");
                    case "NAME_DESC":
                        return (b.name || "").localeCompare(a.name || "");
                    case "MOST_VISITS":
                        return b.appointmentCount - a.appointmentCount;
                    case "CODE_ASC":
                        return (a.patientCode || 99999) - (b.patientCode || 99999);
                    case "RECENT_VISIT":
                    default: {
                        const dateA = a.lastAppointment ? new Date(a.lastAppointment.startTime).getTime() : 0;
                        const dateB = b.lastAppointment ? new Date(b.lastAppointment.startTime).getTime() : 0;
                        return dateB - dateA;
                    }
                }
            });
    }, [records, searchQuery, filterMode, sortBy]);

    // ─── Pagination ───
    const totalPages = Math.ceil(filteredPatients.length / perPage) || 1;
    const pagedPatients = useMemo(() => {
        const start = (page - 1) * perPage;
        return filteredPatients.slice(start, start + perPage);
    }, [filteredPatients, page, perPage]);

    // Reset page to 1 when filters change
    const handleFilterModeChange = (mode: FilterMode) => {
        setFilterMode(mode);
        setPage(1);
    };

    const handleSearchChange = (val: string) => {
        setSearchQuery(val);
        setPage(1);
    };

    return (
        <div className="space-y-6 font-sans">
            {/* ─── Header Section ─── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E2D8] pb-5">
                <div>
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#8A5E00] bg-[#FFFDF2] px-2.5 py-0.5 rounded-full border border-[#EADBC1]/90 inline-flex items-center gap-1.5 shadow-2xs">
                            <MedicalServicesOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                            Clinical Patient Registry
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-xs font-bold text-[#666666]">
                            {kpiMetrics.total} Verified Health Records
                        </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">
                        Patient Directory
                    </h1>
                    <p className="text-xs sm:text-sm font-medium text-[#525252] mt-0.5">
                        Centralized electronic patient records, active multi-session treatment plans, and medical history dossiers.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                    <Button
                        type="button"
                        onClick={() => setIsRegisterOpen(true)}
                        className="w-full sm:w-auto bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold text-xs rounded-xl shadow-xs gap-1.5 cursor-pointer px-4 h-9"
                    >
                        <AddOutlined sx={{ fontSize: 16 }} />
                        <span>Register New Patient</span>
                    </Button>
                </div>
            </div>

            {/* ─── Top 3 Metric KPI Cards (1-Click Filters) ─── */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4">
                {/* 1. Total Patients */}
                <button
                    type="button"
                    onClick={() => handleFilterModeChange("ALL")}
                    className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border transition-all text-left cursor-pointer group ${
                        filterMode === "ALL"
                            ? "bg-[#FFFDF2] border-[#CA8A04] ring-2 ring-[#FFD700]/30 shadow-xs"
                            : "bg-white border-[#E7E2D8] hover:border-[#D6D0C4] shadow-2xs hover:shadow-xs"
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-[#666666] group-hover:text-[#262626] transition-colors">
                            Total Patients
                        </span>
                        <div className="size-7 sm:size-8 rounded-xl bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center">
                            <PeopleAltOutlined sx={{ fontSize: 16 }} />
                        </div>
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight mt-1.5 sm:mt-2">
                        {kpiMetrics.total}
                    </p>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#666666] mt-1 flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-[#CA8A04]" />
                        <span>All registered records</span>
                    </p>
                </button>

                {/* 2. Active Multi-Session Plans */}
                <button
                    type="button"
                    onClick={() => handleFilterModeChange("ACTIVE_PLANS")}
                    className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border transition-all text-left cursor-pointer group ${
                        filterMode === "ACTIVE_PLANS"
                            ? "bg-[#FFFDF2] border-[#CA8A04] ring-2 ring-[#FFD700]/30 shadow-xs"
                            : "bg-white border-[#E7E2D8] hover:border-[#D6D0C4] shadow-2xs hover:shadow-xs"
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-[#8A5E00] group-hover:text-[#111111] transition-colors">
                            Active Plans
                        </span>
                        <div className="size-7 sm:size-8 rounded-xl bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center">
                            <AutoAwesomeOutlined sx={{ fontSize: 16 }} />
                        </div>
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight mt-1.5 sm:mt-2">
                        {kpiMetrics.activePlans}
                    </p>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#8A5E00] mt-1 flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-[#0A0A0A] animate-pulse" />
                        <span>Multi-session treatments</span>
                    </p>
                </button>

                {/* 3. Active Patients with Visits */}
                <button
                    type="button"
                    onClick={() => handleFilterModeChange("WITH_VISITS")}
                    className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border transition-all text-left cursor-pointer group ${
                        filterMode === "WITH_VISITS"
                            ? "bg-[#FFFDF2] border-[#CA8A04] ring-2 ring-[#FFD700]/30 shadow-xs"
                            : "bg-white border-[#E7E2D8] hover:border-[#D6D0C4] shadow-2xs hover:shadow-xs"
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider text-[#666666] group-hover:text-[#262626] transition-colors">
                            Visit History
                        </span>
                        <div className="size-7 sm:size-8 rounded-xl bg-[#FAFAF9] text-[#404040] border border-[#E7E2D8] flex items-center justify-center">
                            <CalendarMonthOutlined sx={{ fontSize: 16 }} />
                        </div>
                    </div>
                    <p className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight mt-1.5 sm:mt-2">
                        {kpiMetrics.withVisits}
                    </p>
                    <p className="text-[10.5px] sm:text-[11px] font-medium text-[#666666] mt-1 flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        <span>Completed appointments</span>
                    </p>
                </button>
            </div>

            {/* ─── Search & Filter Command Center ─── */}
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E7E2D8] shadow-2xs p-3.5 sm:p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex items-center gap-2">
                        <h2 className="text-sm font-black text-[#111111] tracking-tight">Patient Directory</h2>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                            {filteredPatients.length} Results
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-[#666666] uppercase tracking-wider">
                            Filter Mode:
                        </span>
                        <span className="text-xs font-extrabold text-[#8A5E00] bg-[#F5F3EE] px-2.5 py-0.5 rounded-md border border-[#E7E2D8]">
                            {filterMode.replace("_", " ")}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                    {/* Live Omnisearch Input */}
                    <div className="sm:col-span-8 relative">
                        <SearchOutlined className="size-4 text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => handleSearchChange(e.target.value)}
                            placeholder="Search by patient name, phone (+92...), email, or patient code (#1001)..."
                            className="w-full pl-10 pr-9 h-10 text-xs sm:text-sm bg-[#FAFAF9]/70 border-[#E7E2D8] rounded-2xl text-[#111111] placeholder:text-[#737373] focus:bg-white focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20/10 transition-all font-medium"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => handleSearchChange("")}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#525252] cursor-pointer p-0.5 rounded-full hover:bg-[#E7E2D8]/60"
                                title="Clear search"
                            >
                                <ClearOutlined sx={{ fontSize: 16 }} />
                            </button>
                        )}
                    </div>

                    {/* Sort Order Selector */}
                    <div className="sm:col-span-4">
                        <Select
                            value={sortBy}
                            onValueChange={(val) => setSortBy(val as SortOption)}
                        >
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Sort Order" />
                            </SelectTrigger>
                            <SelectContent position="popper" align="start">
                                <SelectItem value="RECENT_VISIT">Sort: Most Recent Visit</SelectItem>
                                <SelectItem value="NAME_ASC">Sort: Patient Name (A – Z)</SelectItem>
                                <SelectItem value="NAME_DESC">Sort: Patient Name (Z – A)</SelectItem>
                                <SelectItem value="MOST_VISITS">Sort: Most Visits</SelectItem>
                                <SelectItem value="CODE_ASC">Sort: Patient Code (#1001+)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F0ECE3] text-xs">
                    <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider mr-1 w-full sm:w-auto">
                        Quick Views:
                    </span>
                    <button
                        type="button"
                        onClick={() => handleFilterModeChange("ALL")}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            filterMode === "ALL"
                                ? "bg-[#0A0A0A] text-[#FFD700] shadow-2xs"
                                : "bg-[#F5F3EE] hover:bg-[#E7E2D8] text-[#404040]"
                        }`}
                    >
                        All ({kpiMetrics.total})
                    </button>
                    <button
                        type="button"
                        onClick={() => handleFilterModeChange("ACTIVE_PLANS")}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                            filterMode === "ACTIVE_PLANS"
                                ? "bg-[#0A0A0A] text-[#FFD700] shadow-2xs"
                                : "bg-[#F5F3EE] hover:bg-[#E7E2D8] text-[#404040]"
                        }`}
                    >
                        <AutoAwesomeOutlined sx={{ fontSize: 13 }} />
                        <span>Active Plans ({kpiMetrics.activePlans})</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => handleFilterModeChange("WITH_VISITS")}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                            filterMode === "WITH_VISITS"
                                ? "bg-[#0A0A0A] text-[#FFD700] shadow-2xs"
                                : "bg-[#F5F3EE] hover:bg-[#E7E2D8] text-[#404040]"
                        }`}
                    >
                        Visit History ({kpiMetrics.withVisits})
                    </button>
                </div>
            </div>

            {/* ─── Patient Directory Container ─── */}
            <div className="bg-white rounded-2xl sm:rounded-3xl border border-[#E7E2D8] shadow-2xs overflow-hidden">
                {/* 1. Mobile Cards View (Hidden on md and up) */}
                <div className="block md:hidden divide-y divide-[#F0ECE3]">
                    {pagedPatients.length === 0 ? (
                        <div className="py-12 px-4 text-center text-[#666666]">
                            <div className="size-12 rounded-full bg-[#FAFAF9] border border-[#E7E2D8] flex items-center justify-center mx-auto mb-2.5">
                                <PersonOutlineOutlined sx={{ fontSize: 24, color: "#94a3b8" }} />
                            </div>
                            <p className="font-extrabold text-[#262626] text-sm">No matching patient records</p>
                            <p className="text-xs text-[#737373] mt-1">
                                Try adjusting your search keywords or active quick-view filter.
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setSearchQuery("");
                                    setFilterMode("ALL");
                                }}
                                className="mt-3 rounded-xl border-[#D6D0C4] text-xs font-bold cursor-pointer"
                            >
                                Reset Filters
                            </Button>
                        </div>
                    ) : (
                        pagedPatients.map((p) => {
                            const age = getAge(p.dateOfBirth);
                            const cleanPhone = (p.phone || "").replace(/[^0-9]/g, "");

                            return (
                                <div
                                    key={p.id}
                                    className="p-4 space-y-3 hover:bg-[#FAFAF9] transition-colors cursor-pointer"
                                    onClick={() => setDossierPatientId(p.id)}
                                >
                                    {/* Mobile Card Header */}
                                    <div className="flex items-start justify-between gap-2.5">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="font-mono bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] px-1.5 py-0.5 rounded text-[10px] font-bold">
                                                    #{p.patientCode || p.id.slice(-4).toUpperCase()}
                                                </span>
                                                <span className="font-black text-[#111111] text-[15px] sm:text-base truncate">
                                                    {p.name || "Anonymous Patient"}
                                                </span>
                                                {(p.gender || age) && (
                                                    <span className="text-[10px] font-bold text-[#666666] bg-[#F5F3EE] px-1.5 py-0.5 rounded border border-[#E7E2D8] shrink-0">
                                                        {[p.gender, age ? `${age}y` : null].filter(Boolean).join(" · ")}
                                                    </span>
                                                )}
                                            </div>
                                            {p.email && (
                                                <p className="text-[11px] text-[#666666] font-medium truncate mt-0.5">
                                                    {p.email}
                                                </p>
                                            )}
                                        </div>

                                        {/* Action Buttons */}
                                        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => setDossierPatientId(p.id)}
                                                className="size-8 p-0 rounded-xl border-[#E7E2D8] bg-white hover:bg-[#FFFDF2] hover:text-[#111111] text-[#525252] hover:border-[#EADBC1] transition-all cursor-pointer shadow-2xs"
                                                title="Quick Dossier Modal"
                                                aria-label="Quick Dossier Modal"
                                            >
                                                <VisibilityOutlined sx={{ fontSize: 15 }} />
                                            </Button>

                                            <Link href={`${baseRoute}/patients/${p.id}`}>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="size-8 p-0 rounded-xl border-[#E7E2D8] bg-white hover:bg-[#FFFDF2] hover:text-[#111111] text-[#525252] hover:border-[#EADBC1] transition-all cursor-pointer shadow-2xs"
                                                    title="Full Health Record & Dossier"
                                                    aria-label="Full Health Record & Dossier"
                                                >
                                                    <BadgeOutlined sx={{ fontSize: 15 }} />
                                                </Button>
                                            </Link>
                                        </div>
                                    </div>

                                    {/* Contact & WhatsApp */}
                                    {p.phone && (
                                        <div
                                            className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-[#F0ECE3]"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <div className="flex items-center gap-1.5 font-bold text-[#262626]">
                                                <PhoneOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00] shrink-0" />
                                                <span>{p.phone}</span>
                                            </div>
                                            <a
                                                href={`https://wa.me/${cleanPhone}?text=Hello%20${encodeURIComponent(p.name || "Patient")},%20this%20is%20Elite%20Dental%20Centre.`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                                            >
                                                <WhatsApp sx={{ fontSize: 12 }} className="text-emerald-600 shrink-0" />
                                                <span>WhatsApp Reach</span>
                                            </a>
                                        </div>
                                    )}

                                    {/* Medical History */}
                                    {p.medicalAlerts && (
                                        <div className="pt-2 border-t border-[#F0ECE3]">
                                            <MedicalAlertBanner variant="badge" alerts={p.medicalAlerts} />
                                        </div>
                                    )}

                                    {/* Active Plan & Visits */}
                                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECE3] text-xs">
                                        <div className="min-w-0 flex-1">
                                            {p.activePlan ? (
                                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFFDF2] text-[#8A5E00] font-bold text-[10.5px] border border-[#EADBC1] truncate max-w-full">
                                                    <AutoAwesomeOutlined sx={{ fontSize: 12 }} className="text-[#8A5E00] shrink-0" />
                                                    <span className="truncate">{p.activePlan.treatmentName}</span>
                                                </div>
                                            ) : (
                                                <span className="text-[11px] text-[#737373] font-medium">Routine General Care</span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0 text-right">
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black bg-[#F5F3EE] text-[#404040] border border-[#E7E2D8]">
                                                {p.appointmentCount} {p.appointmentCount === 1 ? "Visit" : "Visits"}
                                            </span>
                                            {p.lastAppointment ? (
                                                <span className="text-[10.5px] text-[#666666] font-semibold">
                                                    {formatDate(p.lastAppointment.startTime)}
                                                </span>
                                            ) : (
                                                <span className="text-[10px] text-[#737373]">First-time</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* 2. Desktop & Laptop Table View (Hidden on mobile) */}
                <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse table-fixed min-w-[920px]">
                        <thead>
                            <tr className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[10.5px] font-black uppercase tracking-wider text-[#666666] font-sans">
                                <th className="py-3 px-3 w-[7%] min-w-[65px] text-center"># / ID</th>
                                <th className="py-3 px-3.5 w-[20%] min-w-[175px]">Patient Name</th>
                                <th className="py-3 px-3.5 w-[17%] min-w-[140px]">Contact &amp; Reach</th>
                                <th className="py-3 px-3.5 w-[16%] min-w-[140px]">Medical History</th>
                                <th className="py-3 px-3.5 w-[18%] min-w-[150px]">Active Clinical Plan</th>
                                <th className="py-3 px-3.5 w-[13%] min-w-[115px] whitespace-nowrap">Visit Timeline</th>
                                <th className="py-3 px-3 w-[9%] min-w-[85px] text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0ECE3] text-xs">
                            {pagedPatients.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-16 text-center text-[#666666]">
                                        <div className="size-14 rounded-full bg-[#FAFAF9] border border-[#E7E2D8] flex items-center justify-center mx-auto mb-3">
                                            <PersonOutlineOutlined sx={{ fontSize: 28, color: "#94a3b8" }} />
                                        </div>
                                        <p className="font-extrabold text-[#262626] text-sm">No matching patient records</p>
                                        <p className="text-xs text-[#737373] mt-1">
                                            Try adjusting your search keywords or active quick-view filter.
                                        </p>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setSearchQuery("");
                                                setFilterMode("ALL");
                                            }}
                                            className="mt-3.5 rounded-xl border-[#D6D0C4] text-xs font-bold cursor-pointer"
                                        >
                                            Reset Filters
                                        </Button>
                                    </td>
                                </tr>
                            ) : (
                                pagedPatients.map((p, index) => {
                                    const age = getAge(p.dateOfBirth);
                                    const cleanPhone = (p.phone || "").replace(/[^0-9]/g, "");
                                    const seq = (page - 1) * perPage + index + 1;

                                    return (
                                        <tr
                                            key={p.id}
                                            className={`hover:bg-[#FAFAF9]/70 transition-colors group cursor-pointer ${isDiabeticAlert(p.medicalAlerts) ? "border-l-4 border-l-red-600 bg-red-50/20" : ""}`}
                                            onClick={() => setDossierPatientId(p.id)}
                                        >
                                            {/* 0. Sequence & Patient ID */}
                                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                                                <span className="font-mono text-xs font-black text-[#737373] block leading-none">
                                                    #{seq < 10 ? `0${seq}` : seq}
                                                </span>
                                                <span className="font-mono bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] px-1.5 py-0.5 rounded text-[10px] font-bold inline-block mt-1 shadow-2xs">
                                                    #{p.patientCode || p.id.slice(-4).toUpperCase()}
                                                </span>
                                            </td>

                                            {/* 1. Patient Profile & Demographics (Single-line focus) */}
                                            <td className="py-3.5 px-3.5">
                                                <div className="min-w-0 pr-2">
                                                    <span className="font-black text-[#111111] text-[14.5px] group-hover:text-[#111111] transition-colors block leading-snug tracking-tight truncate">
                                                        {p.name || "Anonymous Patient"}
                                                    </span>
                                                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                                        {(p.gender || age) && (
                                                            <span className="text-[10.5px] font-bold text-[#525252] bg-[#F5F3EE] px-1.5 py-0.5 rounded border border-[#E7E2D8] shrink-0">
                                                                {[p.gender, age ? `${age}y` : null].filter(Boolean).join(" · ")}
                                                            </span>
                                                        )}
                                                        {p.email && (
                                                            <span className="text-[11px] text-[#737373] font-medium truncate max-w-[150px]" title={p.email}>
                                                                {p.email}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* 2. Contact & Reach */}
                                            <td className="py-3.5 px-3.5" onClick={(e) => e.stopPropagation()}>
                                                {p.phone ? (
                                                    <div className="space-y-1">
                                                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#262626]">
                                                            <PhoneOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00] shrink-0" />
                                                            <span className="truncate">{p.phone}</span>
                                                        </div>
                                                        <a
                                                            href={`https://wa.me/${cleanPhone}?text=Hello%20${encodeURIComponent(p.name || "Patient")},%20this%20is%20Elite%20Dental%20Centre.`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 px-2 py-0.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                                        >
                                                            <WhatsApp sx={{ fontSize: 12 }} className="text-emerald-600 shrink-0" />
                                                            <span>WhatsApp Reach</span>
                                                        </a>
                                                    </div>
                                                ) : (
                                                    <span className="text-[#737373] font-mono text-xs">—</span>
                                                )}
                                            </td>

                                            {/* 2b. Medical History */}
                                            <td className="py-3.5 px-3.5">
                                                {p.medicalAlerts ? (
                                                    <MedicalAlertBanner variant="badge" alerts={p.medicalAlerts} />
                                                ) : (
                                                    <span className="text-[11px] text-[#737373] font-medium">None</span>
                                                )}
                                            </td>

                                            {/* 3. Active Clinical Plan */}
                                            <td className="py-3.5 px-3.5">
                                                {p.activePlan ? (
                                                    <div className="p-2 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] space-y-0.5">
                                                        <div className="flex items-center gap-1 text-[#8A5E00] font-extrabold text-xs">
                                                            <AutoAwesomeOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00] shrink-0" />
                                                            <span className="truncate">{p.activePlan.treatmentName}</span>
                                                        </div>
                                                        <p className="text-[10px] text-[#8A5E00] font-semibold truncate">
                                                            Multi-Session Plan ({p.activePlan.totalSessions} Sessions)
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="text-[#666666] font-medium text-xs">
                                                        <span className="text-[#404040] font-bold block">Routine General Care</span>
                                                        <span className="text-[10px] text-[#737373]">No multi-session plan active</span>
                                                    </div>
                                                )}
                                            </td>

                                            {/* 4. Visit Timeline & History */}
                                            <td className="py-3.5 px-3.5">
                                                <div className="space-y-1">
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-black bg-[#F5F3EE] text-[#262626] border border-[#E7E2D8] whitespace-nowrap">
                                                        {p.appointmentCount} {p.appointmentCount === 1 ? "Encounter" : "Encounters"}
                                                    </span>
                                                    {p.lastAppointment ? (
                                                        <p className="text-[11px] text-[#525252] font-semibold flex items-center gap-1 whitespace-nowrap">
                                                            <CalendarMonthOutlined sx={{ fontSize: 12 }} className="text-[#737373] shrink-0" />
                                                            <span>{formatDate(p.lastAppointment.startTime)}</span>
                                                        </p>
                                                    ) : (
                                                        <p className="text-[10px] text-[#737373] whitespace-nowrap">First-time registered</p>
                                                    )}
                                                </div>
                                            </td>

                                            {/* 5. Actions (Directly beneath Actions header) */}
                                            <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => setDossierPatientId(p.id)}
                                                        className="size-8 p-0 rounded-xl border-[#E7E2D8] bg-white hover:bg-[#FFFDF2] hover:text-[#111111] text-[#525252] hover:border-[#EADBC1] transition-all cursor-pointer shadow-2xs shrink-0"
                                                        title="Quick Dossier Modal"
                                                        aria-label="Quick Dossier Modal"
                                                    >
                                                        <VisibilityOutlined sx={{ fontSize: 15 }} />
                                                    </Button>

                                                    <Link href={`${baseRoute}/patients/${p.id}`}>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="size-8 p-0 rounded-xl border-[#E7E2D8] bg-white hover:bg-[#FFFDF2] hover:text-[#111111] text-[#525252] hover:border-[#EADBC1] transition-all cursor-pointer shadow-2xs shrink-0"
                                                            title="Full Health Record & Dossier"
                                                            aria-label="Full Health Record & Dossier"
                                                        >
                                                            <BadgeOutlined sx={{ fontSize: 15 }} />
                                                        </Button>
                                                    </Link>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* ─── Pagination Footer ─── */}
                {totalPages > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between px-4 sm:px-6 py-4 border-t border-[#E7E2D8] bg-[#FAFAF9]/70 gap-3">
                        <p className="text-xs font-semibold text-[#666666] text-center sm:text-left">
                            Showing {(page - 1) * perPage + 1}–{Math.min(page * perPage, filteredPatients.length)} of {filteredPatients.length} patients
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap justify-center">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page <= 1}
                                onClick={() => setPage(page - 1)}
                                className="size-8 p-0 rounded-xl border border-[#E7E2D8] bg-white text-[#404040] hover:bg-[#FAFAF9] cursor-pointer disabled:opacity-40"
                                aria-label="Previous page"
                            >
                                <ChevronLeftOutlined sx={{ fontSize: 16 }} />
                            </Button>
                            {Array.from({ length: Math.min(totalPages, 6) }).map((_, i) => (
                                <Button
                                    key={i}
                                    size="sm"
                                    onClick={() => setPage(i + 1)}
                                    className={`size-8 p-0 rounded-xl text-xs font-black transition-all cursor-pointer ${
                                        page === i + 1
                                            ? "bg-[#0A0A0A] text-white shadow-xs"
                                            : "border border-[#E7E2D8] bg-white text-[#404040] hover:bg-[#FAFAF9]"
                                    }`}
                                >
                                    {i + 1}
                                </Button>
                            ))}
                            {totalPages > 6 && <span className="text-[#737373] text-xs px-1">…</span>}
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page >= totalPages}
                                onClick={() => setPage(page + 1)}
                                className="size-8 p-0 rounded-xl border border-[#E7E2D8] bg-white text-[#404040] hover:bg-[#FAFAF9] cursor-pointer disabled:opacity-40"
                                aria-label="Next page"
                            >
                                <ChevronRightOutlined sx={{ fontSize: 16 }} />
                            </Button>
                        </div>
                    </div>
                )}
            </div>

            {/* ─── In-Page Patient Dossier Dialog ─── */}
            <PatientHistoryDialog
                patientId={dossierPatientId}
                open={Boolean(dossierPatientId)}
                onOpenChange={(open) => {
                    if (!open) setDossierPatientId(null);
                }}
            />

            {/* ─── In-Page Register New Patient Dialog ─── */}
            <RegisterPatientDialog
                open={isRegisterOpen}
                onOpenChange={setIsRegisterOpen}
                onSuccess={(newPatient) => {
                    setRecords((prev) => [newPatient, ...prev]);
                }}
            />
        </div>
    );
}
