"use client";

import { useState, useMemo, useCallback, useEffect, Fragment } from "react";
import { getKarachiDateKey, getKarachiDayBounds, getKarachiDayBoundsFromKey, formatKarachiDate } from "@/lib/format";
import { checkoutAppointment } from "@/app/actions/billing";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import FilterListOutlinedIcon from "@mui/icons-material/FilterListOutlined";
import ChevronLeftOutlinedIcon from "@mui/icons-material/ChevronLeftOutlined";
import ChevronRightOutlinedIcon from "@mui/icons-material/ChevronRightOutlined";
import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import EventBusyOutlinedIcon from "@mui/icons-material/EventBusyOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import MedicalServicesOutlinedIcon from "@mui/icons-material/MedicalServicesOutlined";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import DirectionsWalkOutlinedIcon from "@mui/icons-material/DirectionsWalkOutlined";
import LanguageOutlinedIcon from "@mui/icons-material/LanguageOutlined";
import ArrowForwardOutlinedIcon from "@mui/icons-material/ArrowForwardOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import { DatePicker } from "@/components/ui/date-picker";
import { PremiumLoader } from "@/components/ui/premium-loader";
import { fetchApi } from "@/lib/api-client";
import ReceiptDialog from "@/components/admin/ReceiptDialog";
import PatientHistoryDialog from "@/components/shared/PatientHistoryDialog";
import CheckoutDialog from "@/components/shared/CheckoutDialog";
import CreateInvoiceModal from "@/features/billing/CreateInvoiceModal";
import { buildInvoiceReceiptData } from "@/features/billing/types";
import type { ReceiptData } from "@/components/admin/ReceiptDialog";
import SendPrecautionsModal from "@/components/shared/SendPrecautionsModal";
import { buildAppointmentReceiptData } from "@/lib/receipt";
import StatusBadge from "@/components/shared/StatusBadge";
import MedicalAlertBanner, { isDiabeticAlert } from "@/components/shared/MedicalAlertBanner";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogCancel,
    AlertDialogAction,
} from "@/components/ui/alert-dialog";
import EmptyState from "@/components/shared/EmptyState";
import { formatPKR, formatDate, formatTime, statusColors } from "@/lib/utils";
import { consumePendingAppointmentSearch, subscribeAppointmentSearch } from "@/lib/search-handoff";
import type { Appointment, TimeSlot, DoctorOption } from "@/lib/types";





import RescheduleDialog from "./RescheduleDialog";
import ExtendVisitDialog from "./ExtendVisitDialog";
import MoreTimeOutlinedIcon from "@mui/icons-material/MoreTimeOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import UndoOutlinedIcon from "@mui/icons-material/UndoOutlined";

// ─── Main Table ─────────────────────────────────────────────

export default function AppointmentsTable({
    appointments: initialAppointments,
    userRole = "ADMIN",
    initialSearch = "",
}: {
    appointments: Appointment[],
    userRole?: string,
    initialSearch?: string,
}) {
    const router = useRouter();
    const [appointments, setAppointments] = useState(initialAppointments);

    // Sync server-refreshed data into local state so that router.refresh()
    // after reschedule/booking/cancel is immediately reflected in the table
    useEffect(() => {
        setAppointments(initialAppointments);
    }, [initialAppointments]);
    const [search, setSearch] = useState(initialSearch);
    const [statusFilter, setStatusFilter] = useState<string[]>([]);
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [treatmentFilter, setTreatmentFilter] = useState("");
    const [doctorFilter, setDoctorFilter] = useState("");
    const [page, setPage] = useState(1);
    const [timelineFilter, setTimelineFilter] = useState<"all_active" | "today" | "tomorrow" | "upcoming" | "past" | "pending_payment" | "all">(
        initialSearch ? "all" : "all_active"
    );

    useEffect(() => {
        const pending = consumePendingAppointmentSearch();
        const resolved = pending || initialSearch;
        if (resolved) {
            setSearch(resolved);
            setTimelineFilter("all");
            setPage(1);
        }
        return subscribeAppointmentSearch((term) => {
            setSearch(term);
            setTimelineFilter("all");
            setPage(1);
        });
    }, [initialSearch]);
    const [perPage, setPerPage] = useState(25);
    const [detailId, setDetailId] = useState<string | null>(null);
    const [rescheduleApt, setRescheduleApt] = useState<Appointment | null>(null);
    const [extendApt, setExtendApt] = useState<Appointment | null>(null);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [checkingOutId, setCheckingOutId] = useState<string | null>(null);
    const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
    const [confirmMissedId, setConfirmMissedId] = useState<string | null>(null);
    const [checkoutApt, setCheckoutApt] = useState<Appointment | null>(null);
    const [checkoutError, setCheckoutError] = useState<string | null>(null);
    const [amountValue, setAmountValue] = useState<string>("");
    const [discountPercent, setDiscountPercent] = useState<string>("0");
    const [receiptApt, setReceiptApt] = useState<Appointment | null>(null);
    const [invoiceReceiptData, setInvoiceReceiptData] = useState<ReceiptData | null>(null);
    const [invoiceApt, setInvoiceApt] = useState<Appointment | null>(null);
    const [autoPrintReceipt, setAutoPrintReceipt] = useState(false);
    const [historyPatientId, setHistoryPatientId] = useState<string | null>(null);
    const [precautionsApt, setPrecautionsApt] = useState<Appointment | null>(null);
    const [adminConfirmPastApt, setAdminConfirmPastApt] = useState<Appointment | null>(null);

    // Helper to determine the bucket of an appointment based on today's local date
    const getAptBucket = useCallback((startTimeStr: string) => {
        const aptKey = getKarachiDateKey(startTimeStr);

        if (aptKey === getKarachiDayBounds(0).dateKey) return "today";
        if (aptKey === getKarachiDayBounds(1).dateKey) return "tomorrow";
        if (aptKey > getKarachiDayBounds(1).dateKey) return "upcoming";
        return "past";
    }, []);

    // 4 KPI Summary Metrics from Screen 1
    const kpiStats = useMemo(() => {
        let today = 0;
        let upcoming = 0;
        let completed = 0;
        let cancelled = 0;

        for (const a of appointments) {
            const bucket = getAptBucket(a.startTime);
            if (bucket === "today") {
                today++;
            } else if (bucket === "tomorrow" || bucket === "upcoming") {
                upcoming++;
            }
            if (a.status === "COMPLETED") {
                completed++;
            } else if (a.status === "CANCELLED" || a.status === "Not_Visited") {
                cancelled++;
            }
        }
        return { today, upcoming, completed, cancelled };
    }, [appointments, getAptBucket]);

    // Assigned specialist mapping (single-doctor practice fallback)
    const getDoctorForAppointment = useCallback((apt: Appointment) => {
        if (apt.doctor) {
            return {
                name: apt.doctor.name,
                role: apt.doctor.role.split("&")[0].trim(),
                operatory: apt.doctor.operatory || "Main Operatory",
            };
        }
        return { name: "Attending Dentist", role: "Dental Surgeon", operatory: "Main Operatory" };
    }, []);

    // Quick counts for the timeline switcher
    const timelineCounts = useMemo(() => {
        let today = 0;
        let tomorrow = 0;
        let upcoming = 0;
        let past = 0;
        let active = 0;
        let pendingPayment = 0;

        for (const a of appointments) {
            if (a.status === "COMPLETED" && (!a.amountPaid || a.amountPaid === 0)) {
                pendingPayment++;
            }
            const bucket = getAptBucket(a.startTime);
            if (bucket === "today") {
                today++;
                if (a.status !== "CANCELLED") active++;
            } else if (bucket === "tomorrow" || bucket === "upcoming") {
                upcoming++;
                if (a.status !== "CANCELLED") active++;
            } else {
                past++;
            }
        }
        return { today, tomorrow, upcoming, past, active, pendingPayment, total: appointments.length };
    }, [appointments, getAptBucket]);

    // Get unique treatments for the dropdown
    const uniqueTreatments = useMemo(() => {
        const names = new Set(appointments.map(a => a.treatment.name));
        return Array.from(names).sort();
    }, [appointments]);

    const uniqueDoctors = useMemo(() => {
        const names = new Set<string>();
        appointments.forEach((a) => {
            if (a.doctor?.name) names.add(a.doctor.name);
        });
        return Array.from(names).sort();
    }, [appointments]);

    const filtered = useMemo(() => {
        return appointments.filter((a) => {
            const q = search.toLowerCase();
            const matchSearch = !search ||
                a.id.toLowerCase().includes(q) ||
                a.guestName?.toLowerCase().includes(q) ||
                a.patient?.name?.toLowerCase().includes(q) ||
                a.treatment.name.toLowerCase().includes(q) ||
                a.guestPhone?.toLowerCase().includes(q) ||
                a.patient?.phone?.toLowerCase().includes(q) ||
                (a.patient?.patientCode !== undefined && a.patient?.patientCode !== null && String(a.patient.patientCode).includes(search.replace(/^#/, "").trim()));
            const matchStatus = statusFilter.length === 0 || statusFilter.includes(a.status);
            const aptDate = new Date(a.startTime);
            const matchDateFrom = !dateFrom || aptDate >= getKarachiDayBoundsFromKey(dateFrom).startUtc;
            const matchDateTo = !dateTo || aptDate <= getKarachiDayBoundsFromKey(dateTo).endUtc;
            const matchTreatment = !treatmentFilter || a.treatment.name === treatmentFilter;
            const matchDoctor = !doctorFilter || a.doctor?.name === doctorFilter;

            // Timeline filter
            const bucket = getAptBucket(a.startTime);
            let matchTimeline = true;
            if (timelineFilter === "today") matchTimeline = bucket === "today";
            else if (timelineFilter === "tomorrow") matchTimeline = bucket === "tomorrow";
            else if (timelineFilter === "upcoming") matchTimeline = bucket === "tomorrow" || bucket === "upcoming";
            else if (timelineFilter === "past") matchTimeline = bucket === "past";
            else if (timelineFilter === "pending_payment") matchTimeline = a.status === "COMPLETED" && (!a.amountPaid || a.amountPaid === 0);
            else if (timelineFilter === "all_active") matchTimeline = bucket !== "past" || a.status === "SCHEDULED" || a.status === "CONFIRMED" || a.status === "RESCHEDULED";

            return matchSearch && matchStatus && matchDateFrom && matchDateTo && matchTreatment && matchDoctor && matchTimeline;
        });
    }, [appointments, search, statusFilter, dateFrom, dateTo, treatmentFilter, doctorFilter, timelineFilter, getAptBucket]);

    // Strict chronological sequence:
    // Today comes first (sorted by 2 PM, then 3 PM, etc.)
    // Tomorrow comes next (sorted by 10 AM, then 2 PM, etc.)
    // Upcoming comes next (sorted day by day, time by time)
    // Past comes next (most recent first)
    const sorted = useMemo(() => {
        return [...filtered].sort((a, b) => {
            const timeA = new Date(a.startTime).getTime();
            const timeB = new Date(b.startTime).getTime();
            const bucketA = getAptBucket(a.startTime);
            const bucketB = getAptBucket(b.startTime);

            if (timelineFilter === "all_active" || timelineFilter === "all") {
                const rank: Record<string, number> = {
                    today: 1,
                    tomorrow: 2,
                    upcoming: 3,
                    past: 4,
                };
                const rankA = rank[bucketA] ?? 5;
                const rankB = rank[bucketB] ?? 5;

                if (rankA !== rankB) {
                    return rankA - rankB; // Today first, then Tomorrow, then Upcoming, then Past
                }

                // If in same bucket (e.g. both Today):
                // Strict chronological sequence: 2 PM comes before 3 PM!
                if (bucketA === "past") {
                    return timeB - timeA;
                }
                return timeA - timeB;
            }

            if (timelineFilter === "past") {
                return timeB - timeA;
            }

            // For "today", "tomorrow", "upcoming":
            return timeA - timeB; // Earliest time slot first
        });
    }, [filtered, timelineFilter, getAptBucket]);

    const totalPages = Math.ceil(sorted.length / perPage);
    const paged = sorted.slice((page - 1) * perPage, page * perPage);

    const toggleStatus = (s: string) => {
        setStatusFilter((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);
        setPage(1);
    };

    const selectedApt = detailId ? appointments.find((a) => a.id === detailId) : null;

    function handleRescheduleSuccess() {
        // Refresh server components to get fresh data instantly
        router.refresh();
    }

    async function handleCancelConfirmed(aptId: string) {
        setCancellingId(aptId);
        setConfirmCancelId(null);
        try {
            const res = await fetchApi(`/api/appointments/${aptId}/reschedule`, {
                method: "PATCH",
                body: JSON.stringify({ cancel: true }),
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                toast.error("Cancellation Failed", {
                    description: errData?.error || "Failed to cancel appointment. Please try again.",
                });
                return;
            }
            setAppointments((prev) =>
                prev.map((a) => a.id === aptId ? { ...a, status: "CANCELLED" } : a)
            );
            toast.success("Appointment Cancelled", { description: "The appointment has been cancelled successfully." });
        } catch {
            toast.error("Cancellation Failed", { description: "Failed to cancel appointment. Please try again." });
        } finally {
            setCancellingId(null);
        }
    }

    async function handleStatusChange(aptId: string, status: string) {
        setCheckingOutId(aptId);
        try {
            const res = await fetchApi(`/api/appointments/${aptId}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status }),
            });
            if (res.ok) {
                setAppointments((prev) =>
                    prev.map((a) => a.id === aptId ? { ...a, status } : a)
                );
            } else {
                const errData = await res.json().catch(() => ({}));
                toast.error("Update Failed", { description: errData?.error || "Failed to update appointment status." });
            }
        } catch {
            toast.error("Update Failed", { description: "Failed to update appointment status. Please try again." });
        } finally {
            setCheckingOutId(null);
        }
    }

    const hasActiveFilters = search || statusFilter.length > 0 || dateFrom || dateTo || treatmentFilter || doctorFilter || timelineFilter !== "all_active";

    function clearAllFilters() {
        setSearch("");
        setStatusFilter([]);
        setDateFrom("");
        setDateTo("");
        setTreatmentFilter("");
        setDoctorFilter("");
        setTimelineFilter("all_active");
        setPage(1);
    }

    return (
        <div className="space-y-5 font-sans">
            {/* Top 4 KPI Summary Cards Styled to Elite Dental Theme */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* Today's Appointments */}
                <div
                    onClick={() => {
                        setTimelineFilter("today");
                        setStatusFilter([]);
                        setPage(1);
                    }}
                    className={`p-5 rounded-3xl border transition-all cursor-pointer ${timelineFilter === "today" && statusFilter.length === 0
                        ? "bg-[#FFFDF2] border-[#CA8A04] ring-2 ring-[#FFD700]/30 shadow-xs"
                        : "bg-white border-[#E7E2D8] hover:border-[#EADBC1] shadow-2xs hover:shadow-xs"
                        }`}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Today&apos;s Appointments</p>
                            <p className="text-3xl font-black text-[#111111] tracking-tight mt-1">{kpiStats.today}</p>
                        </div>
                        <div className="size-12 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] flex items-center justify-center shadow-2xs">
                            <CalendarTodayOutlinedIcon sx={{ fontSize: 20 }} />
                        </div>
                    </div>
                    <p className="text-[11px] font-semibold text-[#8A5E00] mt-2 flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Live on-site schedule</span>
                    </p>
                </div>

                {/* Upcoming Appointments */}
                <div
                    onClick={() => {
                        setTimelineFilter("upcoming");
                        setStatusFilter([]);
                        setPage(1);
                    }}
                    className={`p-5 rounded-3xl border transition-all cursor-pointer ${timelineFilter === "upcoming" && statusFilter.length === 0
                        ? "bg-[#FFFDF2] border-[#CA8A04] ring-2 ring-[#FFD700]/30 shadow-xs"
                        : "bg-white border-[#E7E2D8] hover:border-[#EADBC1] shadow-2xs hover:shadow-xs"
                        }`}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Upcoming Appointments</p>
                            <p className="text-3xl font-black text-[#111111] tracking-tight mt-1">{kpiStats.upcoming}</p>
                        </div>
                        <div className="size-12 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1]/60 text-[#8A5E00] flex items-center justify-center shadow-2xs">
                            <AccessTimeOutlinedIcon sx={{ fontSize: 20 }} />
                        </div>
                    </div>
                    <p className="text-[11px] font-semibold text-[#666666] mt-2">
                        Next 40 days booked
                    </p>
                </div>

                {/* Completed Appointments */}
                <div
                    onClick={() => {
                        setStatusFilter(["COMPLETED"]);
                        setTimelineFilter("all");
                        setPage(1);
                    }}
                    className={`p-5 rounded-3xl border transition-all cursor-pointer ${statusFilter.includes("COMPLETED")
                        ? "bg-emerald-50/60 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs"
                        : "bg-white border-[#E7E2D8] hover:border-emerald-300 shadow-2xs hover:shadow-xs"
                        }`}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Completed Appointments</p>
                            <p className="text-3xl font-black text-[#111111] tracking-tight mt-1">{kpiStats.completed}</p>
                        </div>
                        <div className="size-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shadow-2xs">
                            <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 20 }} />
                        </div>
                    </div>
                    <p className="text-[11px] font-semibold text-emerald-700 mt-2">
                        Discharged &amp; reconciled
                    </p>
                </div>

                {/* Cancelled / Missed Appointments */}
                <div
                    onClick={() => {
                        setStatusFilter(["CANCELLED", "Not_Visited"]);
                        setTimelineFilter("all");
                        setPage(1);
                    }}
                    className={`p-5 rounded-3xl border transition-all cursor-pointer ${statusFilter.includes("CANCELLED") || statusFilter.includes("Not_Visited")
                        ? "bg-rose-50/60 border-rose-500 ring-2 ring-rose-500/20 shadow-xs"
                        : "bg-white border-[#E7E2D8] hover:border-rose-300 shadow-2xs hover:shadow-xs"
                        }`}
                >
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Cancelled / Missed</p>
                            <p className="text-3xl font-black text-[#111111] tracking-tight mt-1">{kpiStats.cancelled}</p>
                        </div>
                        <div className="size-12 rounded-2xl bg-rose-50 border border-rose-200/80 text-rose-600 flex items-center justify-center shadow-2xs">
                            <PersonOffOutlinedIcon sx={{ fontSize: 20 }} />
                        </div>
                    </div>
                    <p className="text-[11px] font-semibold text-rose-600 mt-2">
                        Released chair slots
                    </p>
                </div>
            </div>

            {/* Quick Timeline Selector */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F5F3EE]/90 border border-[#E7E2D8] rounded-2xl shadow-xs w-full sm:w-fit">
                <button
                    onClick={() => { setTimelineFilter("all_active"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${timelineFilter === "all_active"
                        ? "bg-white text-[#8A5E00] font-bold shadow-xs border border-[#E7E2D8]"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    <AutoAwesomeOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                    <span>Active Schedule</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${timelineFilter === "all_active" ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]" : "bg-[#E7E2D8] text-[#525252]"
                        }`}>
                        {timelineCounts.active}
                    </span>
                </button>

                <button
                    onClick={() => { setTimelineFilter("today"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${timelineFilter === "today"
                        ? "bg-white text-[#8A5E00] font-bold shadow-xs border border-[#E7E2D8]"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>Today</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${timelineFilter === "today" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-[#E7E2D8] text-[#525252]"
                        }`}>
                        {timelineCounts.today}
                    </span>
                </button>

                <button
                    onClick={() => { setTimelineFilter("upcoming"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${timelineFilter === "upcoming"
                        ? "bg-white text-[#8A5E00] font-bold shadow-xs border border-[#E7E2D8]"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    <AccessTimeOutlinedIcon sx={{ fontSize: 14 }} className="text-[#666666]" />
                    <span>Upcoming</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${timelineFilter === "upcoming" ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]" : "bg-[#E7E2D8] text-[#525252]"
                        }`}>
                        {timelineCounts.upcoming}
                    </span>
                </button>

                <button
                    onClick={() => { setTimelineFilter("past"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${timelineFilter === "past"
                        ? "bg-white text-[#111111] font-bold shadow-xs border border-[#E7E2D8]"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    <HistoryOutlinedIcon sx={{ fontSize: 14 }} className="text-[#666666]" />
                    <span>Past &amp; History</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${timelineFilter === "past" ? "bg-[#F5F3EE] text-[#262626] border border-[#D6D0C4]" : "bg-[#E7E2D8] text-[#525252]"
                        }`}>
                        {timelineCounts.past}
                    </span>
                </button>

                <button
                    onClick={() => { setTimelineFilter("pending_payment"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap ${timelineFilter === "pending_payment"
                        ? "bg-white text-amber-900 font-bold shadow-xs border border-amber-300"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    <span>Pending Payment</span>
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${timelineFilter === "pending_payment" ? "bg-amber-50 text-amber-800 border border-amber-200" : timelineCounts.pendingPayment > 0 ? "bg-amber-100 text-amber-800" : "bg-[#E7E2D8] text-[#525252]"
                        }`}>
                        {timelineCounts.pendingPayment}
                    </span>
                </button>

                <button
                    onClick={() => { setTimelineFilter("all"); setPage(1); }}
                    className={`px-3 py-1.5 text-xs rounded-xl transition-all cursor-pointer whitespace-nowrap ${timelineFilter === "all"
                        ? "bg-white text-[#111111] font-bold shadow-xs border border-[#E7E2D8]"
                        : "text-[#525252] hover:text-[#111111] hover:bg-white/50 font-medium"
                        }`}
                >
                    All ({timelineCounts.total})
                </button>
            </div>

            {/* Screen 1: Filter Command Center */}
            <div className="bg-white border border-[#E7E2D8] rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F0ECE3]">
                    <div className="flex items-center gap-2">
                        <span className="text-base font-black text-[#111111] tracking-tight">Appointments List</span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                            {filtered.length} Results
                        </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[#666666] font-medium">
                        <span>Active Filter Mode:</span>
                        <strong className="text-[#262626] uppercase font-bold">{timelineFilter.replace("_", " ")}</strong>
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                    {/* Search */}
                    <div className="relative w-full lg:flex-1 min-w-0">
                        <SearchOutlinedIcon sx={{ fontSize: 16 }} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373]" />
                        <Input
                            placeholder="Search patient name, procedure, phone number..."
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                            className="pl-10 h-10 w-full bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] placeholder:text-[#737373] focus:bg-white focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 rounded-xl text-xs sm:text-sm font-medium"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-3 lg:shrink-0">
                        {/* Treatment Selector */}
                        <div className="w-full lg:w-56">
                            <Select
                                value={treatmentFilter || "ALL"}
                                onValueChange={(val) => { setTreatmentFilter(val === "ALL" ? "" : val); setPage(1); }}
                            >
                                <SelectTrigger className="w-full h-10 px-3.5 text-xs sm:text-sm whitespace-nowrap">
                                    <SelectValue placeholder="All Procedures" />
                                </SelectTrigger>
                                <SelectContent position="popper" side="bottom" align="start" className="max-h-64 min-w-[var(--radix-select-trigger-width)]">
                                    <SelectItem value="ALL">All Procedures</SelectItem>
                                    {uniqueTreatments.map((t) => (
                                        <SelectItem key={t} value={t}>{t}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Doctor Filter */}
                        <div className="w-full lg:w-52">
                            <Select
                                value={doctorFilter || "ALL"}
                                onValueChange={(val) => { setDoctorFilter(val === "ALL" ? "" : val); setPage(1); }}
                            >
                                <SelectTrigger className="w-full h-10 px-3.5 text-xs sm:text-sm whitespace-nowrap">
                                    <SelectValue placeholder="All Doctors" />
                                </SelectTrigger>
                                <SelectContent position="popper" side="bottom" align="end" className="max-h-64 min-w-[var(--radix-select-trigger-width)]">
                                    <SelectItem value="ALL">All Doctors</SelectItem>
                                    {uniqueDoctors.map((d) => (
                                        <SelectItem key={d} value={d}>{d}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {/* Status Pill Filters */}
                    <div className="flex flex-wrap gap-2 items-center">
                        <span className="text-[11px] text-[#666666] uppercase tracking-wider font-extrabold flex items-center gap-1">
                            <FilterListOutlinedIcon sx={{ fontSize: 13 }} className="text-[#8A5E00]" /> Status:
                        </span>
                        {["SCHEDULED", "CONFIRMED", "RESCHEDULED", "COMPLETED", "CANCELLED", "Not_Visited"].map((s) => {
                            const isSelected = statusFilter.includes(s);
                            let activeBadge = "bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1] font-bold";
                            if (s === "SCHEDULED") activeBadge = "bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1] font-bold";
                            if (s === "CONFIRMED") activeBadge = "bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1] font-bold";
                            if (s === "RESCHEDULED") activeBadge = "bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1] font-bold";
                            if (s === "COMPLETED") activeBadge = "bg-emerald-50 text-emerald-800 border-emerald-300 font-bold";
                            if (s === "CANCELLED") activeBadge = "bg-rose-50 text-rose-800 border-rose-300 font-bold";
                            if (s === "Not_Visited") activeBadge = "bg-amber-50 text-amber-800 border-amber-300 font-bold";

                            return (
                                <button
                                    key={s}
                                    onClick={() => toggleStatus(s)}
                                    className={`px-3 py-1 rounded-full text-xs transition-premium cursor-pointer border ${isSelected
                                        ? `${activeBadge} shadow-2xs`
                                        : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]/80 border-[#E7E2D8]/60 font-medium"
                                        }`}
                                >
                                    {s === "Not_Visited" ? "Missed" : s.replace("_", " ")}
                                </button>
                            );
                        })}
                    </div>

                    {/* Date Range Picker */}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-[#666666] uppercase tracking-wider font-extrabold flex items-center gap-1">
                            <CalendarTodayOutlinedIcon sx={{ fontSize: 12 }} className="text-[#8A5E00]" /> Date:
                        </span>
                        <DatePicker
                            value={dateFrom}
                            onChange={(val) => { setDateFrom(val); setPage(1); }}
                            placeholder="From"
                            compact
                        />
                        <span className="text-[#737373]">→</span>
                        <DatePicker
                            value={dateTo}
                            onChange={(val) => { setDateTo(val); setPage(1); }}
                            placeholder="To"
                            compact
                        />
                        {hasActiveFilters && (
                            <button
                                onClick={clearAllFilters}
                                className="text-xs text-[#666666] hover:text-red-600 flex items-center gap-1 transition-colors font-bold ml-1 cursor-pointer"
                            >
                                <CloseOutlinedIcon sx={{ fontSize: 12 }} /> Reset Filters
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="bg-white border border-[#E7E2D8] rounded-3xl overflow-hidden shadow-xs">
                    {/* 1. Mobile Cards View (Visible on mobile screens < md) */}
                    <div className="block md:hidden divide-y divide-[#F0ECE3]">
                        {paged.length === 0 ? (
                            <EmptyState
                                icon={EventBusyOutlinedIcon}
                                title="No Appointments Found"
                                description="No appointments match your current filters. Try adjusting your search or status filter."
                            />
                        ) : (
                            paged.map((apt, index) => {
                                const start = new Date(apt.startTime);
                                const isPastDate = getKarachiDateKey(apt.startTime) < getKarachiDateKey();
                                const currentDateKey = getKarachiDateKey(start);
                                const prevApt = index > 0 ? paged[index - 1] : null;
                                const prevDateKey = prevApt ? getKarachiDateKey(prevApt.startTime) : null;
                                const isNewDayGroup = currentDateKey !== prevDateKey;
                                const bucket = getAptBucket(apt.startTime);
                                const assignedDoc = getDoctorForAppointment(apt);

                                return (
                                    <Fragment key={`mob-${apt.id}`}>
                                        {isNewDayGroup && (
                                            <div className="bg-[#FAFAF9]/95 px-4 py-2.5 border-y border-[#E7E2D8] flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    {bucket === "today" ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                                            <span className="relative flex h-2 w-2">
                                                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                                                            </span>
                                                            TODAY
                                                        </span>
                                                    ) : bucket === "tomorrow" ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                                            <CalendarMonthOutlinedIcon sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                                                            TOMORROW
                                                        </span>
                                                    ) : bucket === "upcoming" ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                                            <AccessTimeOutlinedIcon sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                                                            UPCOMING
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F5F3EE] text-[#404040] border border-[#D6D0C4]">
                                                            <HistoryOutlinedIcon sx={{ fontSize: 13 }} className="text-[#525252]" />
                                                            PAST
                                                        </span>
                                                    )}
                                                    <span className="text-xs font-black text-[#111111]">
                                                        {formatKarachiDate(start, "long")}
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        <div
                                            onClick={() => setDetailId(apt.id)}
                                            className="p-4 space-y-3 bg-white hover:bg-[#FFFDF2]/40 transition-colors cursor-pointer"
                                        >
                                            {/* Patient & Status */}
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <span className="font-extrabold text-[#111111] text-sm">
                                                            {apt.guestName || apt.patient?.name || "Unknown Patient"}
                                                        </span>
                                                        {(apt.patient?.noShowCount ?? 0) > 0 && (
                                                            <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700 border border-red-200">
                                                                <WarningAmberOutlinedIcon sx={{ fontSize: 12 }} />
                                                                {apt.patient?.noShowCount} Missed
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2 text-xs text-[#666666] font-medium mt-0.5">
                                                        <span>{apt.guestPhone || apt.patient?.phone || "No Phone"}</span>
                                                        {apt.bookedBy && (
                                                            <span className="text-[10px] text-[#737373]">· via {apt.bookedBy.replace("_", " ").toLowerCase()}</span>
                                                        )}
                                                    </div>
                                                    {apt.patient?.medicalAlerts && (
                                                        <MedicalAlertBanner variant="badge" alerts={apt.patient.medicalAlerts} className="mt-1.5" />
                                                    )}
                                                </div>
                                                <div className="shrink-0">
                                                    <StatusBadge status={apt.status} />
                                                </div>
                                            </div>

                                            {/* Details Grid */}
                                            <div className="text-xs">
                                                <div className="flex items-center gap-1.5 bg-[#FAFAF9]/90 px-3 py-2 rounded-xl border border-[#E7E2D8]/70">
                                                    <MedicalServicesOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00] shrink-0" />
                                                    <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                                                        <div className="min-w-0">
                                                            <span className="font-bold text-[#111111] truncate block">{apt.treatment.name}</span>
                                                            {apt.doctor?.name && (
                                                                <span className="text-[11px] font-semibold text-[#8A5E00] truncate block">
                                                                    {apt.doctor.name}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="text-[10px] font-extrabold text-[#8A5E00] bg-[#FFFDF2] px-1.5 py-0.2 rounded border border-[#EADBC1] shrink-0">
                                                            {formatPKR(apt.price || apt.treatment.price)}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Date, Time & Slot */}
                                            <div className="flex items-center justify-between text-xs pt-0.5 px-0.5">
                                                <div className="flex items-center gap-1.5 text-[#404040] font-semibold">
                                                    <CalendarTodayOutlinedIcon sx={{ fontSize: 13 }} className="text-[#737373]" />
                                                    <span>{formatDate(start)}</span>
                                                </div>
                                                <div className="flex items-center gap-1.5 font-black text-[#111111] bg-[#FFFDF2] border border-[#EADBC1]/90 px-2.5 py-1 rounded-xl shadow-2xs">
                                                    <AccessTimeOutlinedIcon sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                                                    <span>{formatTime(start)}</span>
                                                    <span className="text-[10px] font-bold text-[#666666] ml-0.5">({apt.endTime ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000)) : apt.treatment.durationMin}m)</span>
                                                </div>
                                            </div>

                                            {/* Action Bar */}
                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECE3] flex-wrap"
                                            >
                                                <div className="flex items-center gap-1.5">

                                                    {["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(apt.status) && (
                                                        <>
                                                            {(!isPastDate || userRole === "ADMIN") && (
                                                                <button
                                                                    onClick={() => {
                                                                        if (isPastDate) {
                                                                            setAdminConfirmPastApt(apt);
                                                                        } else {
                                                                            setCheckoutApt(apt);
                                                                            setAmountValue("");
                                                                            setDiscountPercent("0");
                                                                        }
                                                                    }}
                                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                                    disabled={checkingOutId === apt.id}
                                                                >
                                                                    {checkingOutId === apt.id ? <AutorenewOutlinedIcon sx={{ fontSize: 13 }} className="animate-spin" /> : <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 13 }} />}
                                                                    <span>Check Out</span>
                                                                </button>
                                                            )}
                                                        </>
                                                    )}

                                                    {apt.status === "COMPLETED" && (!apt.amountPaid || apt.amountPaid === 0) && (
                                                        <button
                                                            onClick={() => {
                                                                setCheckoutApt(apt);
                                                                setAmountValue("");
                                                                setDiscountPercent("0");
                                                            }}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                            disabled={checkingOutId === apt.id}
                                                        >
                                                            <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 13 }} />
                                                            <span>Collect Payment</span>
                                                        </button>
                                                    )}

                                                    {apt.status === "COMPLETED" && (
                                                        <>
                                                            <button
                                                                onClick={() => setPrecautionsApt(apt)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                                                            >
                                                                <WhatsAppIcon sx={{ fontSize: 14 }} className="text-emerald-600" />
                                                                <span>WhatsApp</span>
                                                            </button>
                                                            <button
                                                                onClick={() => setReceiptApt(apt)}
                                                                className="p-1.5 rounded-xl hover:bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] transition-colors cursor-pointer"
                                                                title="Download Receipt"
                                                            >
                                                                <ReceiptLongOutlinedIcon sx={{ fontSize: 15 }} />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-1">
                                                    {!["CANCELLED", "COMPLETED", "Not_Visited"].includes(apt.status) && (
                                                        <button
                                                            onClick={() => setExtendApt(apt)}
                                                            className="p-1.5 rounded-xl hover:bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] transition-colors cursor-pointer"
                                                            title="Extend visit"
                                                            aria-label="Extend visit"
                                                        >
                                                            <MoreTimeOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                    )}
                                                    {["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) && getAptBucket(apt.startTime) === "today" && (
                                                        <button
                                                        onClick={() => handleStatusChange(apt.id, "ARRIVED")}
                                                        className="p-1.5 rounded-xl border border-[#EADBC1] hover:bg-[#FFFDF2] text-[#8A5E00] transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Mark arrived"
                                                        aria-label="Mark arrived"
                                                        disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                    >
                                                        <HowToRegOutlinedIcon sx={{ fontSize: 15 }} />
                                                    </button>
                                                    )}
                                                    {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED") && (
                                                        <button
                                                        onClick={() => setRescheduleApt(apt)}
                                                        className="p-1.5 rounded-xl border border-[#E7E2D8] hover:bg-[#F5F3EE] text-[#404040] transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Reschedule Appointment"
                                                        aria-label="Reschedule Appointment"
                                                        disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                    >
                                                        <RefreshOutlinedIcon sx={{ fontSize: 15 }} />
                                                    </button>
                                                    )}
                                                    {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED") && new Date(apt.startTime) <= new Date() && (
                                                        <button
                                                        onClick={() => setConfirmMissedId(apt.id)}
                                                        className="p-1.5 rounded-xl border border-amber-200 hover:bg-amber-50 text-amber-600 transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Mark as Missed"
                                                        aria-label="Mark as Missed"
                                                        disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                    >
                                                        <PersonOffOutlinedIcon sx={{ fontSize: 15 }} />
                                                    </button>
                                                    )}
                                                    {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED" || apt.status === "IN_PROGRESS") && (
                                                        <button
                                                        onClick={() => setConfirmCancelId(apt.id)}
                                                        className="p-1.5 rounded-xl border border-red-200 hover:bg-red-50 text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Cancel Appointment"
                                                        aria-label="Cancel Appointment"
                                                        disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                    >
                                                        <DeleteOutlineOutlinedIcon sx={{ fontSize: 15 }} />
                                                    </button>
                                                    )}
                                                    {apt.status === "Not_Visited" && (
                                                        <button
                                                        onClick={() => handleStatusChange(apt.id, "SCHEDULED")}
                                                        className="p-1.5 rounded-xl border border-[#EADBC1] hover:bg-[#FFFDF2] text-[#8A5E00] transition-colors cursor-pointer disabled:opacity-50"
                                                        title="Undo missed"
                                                        aria-label="Undo missed"
                                                        disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                    >
                                                        <UndoOutlinedIcon sx={{ fontSize: 15 }} />
                                                    </button>
                                                    )}                                                </div>
                                            </div>
                                        </div>
                                    </Fragment>
                                );
                            })
                        )}
                    </div>

                    {/* 2. Desktop & Tablet Table View (Hidden on mobile < md) */}
                    <div className="hidden md:block overflow-x-auto scrollbar-thin">
                        <table className="w-full text-sm border-collapse">
                            <thead className="bg-[#FAFAF9]/95 border-b border-[#E7E2D8]">
                                <tr>
                                    <th className="text-left pl-4 pr-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap w-[170px]">Patient &amp; Contact</th>
                                    <th className="text-left px-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap w-[150px]">Medical History</th>
                                    <th className="text-left px-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap">Department / Treatment</th>
                                    <th className="text-left px-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap">Appt Date</th>
                                    <th className="text-left px-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap">Appt Time</th>
                                    <th className="text-left px-2.5 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap">Status</th>
                                    <th className="text-right pl-2.5 pr-4 py-3 text-[11px] font-extrabold text-[#666666] uppercase tracking-wider whitespace-nowrap">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0ECE3]/90">
                                {paged.map((apt, index) => {
                                    const start = new Date(apt.startTime);
                                    const isPastDate = getKarachiDateKey(apt.startTime) < getKarachiDateKey();
                                    const currentDateKey = getKarachiDateKey(start);
                                    const prevApt = index > 0 ? paged[index - 1] : null;
                                    const prevDateKey = prevApt ? getKarachiDateKey(prevApt.startTime) : null;
                                    const isNewDayGroup = currentDateKey !== prevDateKey;
                                    const bucket = getAptBucket(apt.startTime);
                                    const patientInitial = (apt.patient?.name || "P").charAt(0).toUpperCase();
                                    const assignedDoc = getDoctorForAppointment(apt);
                                    const rowNumber = (page - 1) * perPage + index + 1;

                                    return (
                                        <Fragment key={apt.id}>
                                            {isNewDayGroup && (
                                                <tr key={`header-${currentDateKey}`} className="bg-[#FAFAF9]/90 border-y border-[#E7E2D8]">
                                                    <td colSpan={7} className="px-5 py-3">
                                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                                            <div className="flex items-center gap-2.5">
                                                                {bucket === "today" ? (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] shadow-2xs">
                                                                        <span className="relative flex h-2 w-2">
                                                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                                                                        </span>
                                                                        TODAY
                                                                    </span>
                                                                ) : bucket === "tomorrow" ? (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] shadow-2xs">
                                                                        <CalendarMonthOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                                                        TOMORROW
                                                                    </span>
                                                                ) : bucket === "upcoming" ? (
                                                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                                                        <AccessTimeOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                                                        UPCOMING
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#F5F3EE] text-[#404040] border border-[#D6D0C4]">
                                                                        <HistoryOutlinedIcon sx={{ fontSize: 13 }} className="text-[#525252]" />
                                                                        PAST RECORD
                                                                    </span>
                                                                )}
                                                                <span className="text-sm font-black text-[#111111] tracking-tight">
                                                                    {formatKarachiDate(start, "long")}
                                                                </span>
                                                            </div>
                                                            <span className="text-xs text-[#666666] font-bold uppercase tracking-wider">
                                                                Sequential Time Order
                                                            </span>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                            <tr
                                                onClick={() => setDetailId(apt.id)}
                                                className={`hover:bg-[#FFFDF2]/40 transition-premium cursor-pointer ${isDiabeticAlert(apt.patient?.medicalAlerts) ? "border-l-4 border-l-red-600 bg-red-50/20" : ""}`}
                                            >
                                                {/* 1. Patient Name & Phone (Compact Left Column) */}
                                                <td className="pl-4 pr-2.5 py-2.5 whitespace-nowrap max-w-[175px]">
                                                    <div className="flex flex-col min-w-0">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span
                                                                className="font-bold text-[#111111] text-xs sm:text-sm truncate"
                                                                title={apt.guestName || apt.patient?.name || "Unknown"}
                                                            >
                                                                {apt.guestName || apt.patient?.name || "Unknown"}
                                                            </span>
                                                            {(apt.patient?.noShowCount ?? 0) > 0 && (
                                                                <span className="inline-flex items-center gap-0.5 rounded bg-red-50 px-1 py-0.5 text-[9px] font-bold text-red-700 border border-red-200 shrink-0" title={`${apt.patient?.noShowCount} previous missed appointments`}>
                                                                    <WarningAmberOutlinedIcon className="size-2.5" />
                                                                    {apt.patient?.noShowCount}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="text-[11px] text-[#737373] font-medium truncate">
                                                            {apt.guestPhone || apt.patient?.phone || "No phone"}
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* 1b. Medical History / Disease Column */}
                                                <td className="px-2.5 py-2.5 max-w-[175px]">
                                                    {apt.patient?.medicalAlerts ? (
                                                        <MedicalAlertBanner variant="badge" alerts={apt.patient.medicalAlerts} />
                                                    ) : (
                                                        <span className="text-[11px] text-[#737373] font-medium">None</span>
                                                    )}
                                                </td>

                                                {/* 2. Department, Treatment & Price (Shifted Left) */}
                                                <td className="px-2.5 py-2.5 whitespace-nowrap">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-bold text-[#111111] text-xs sm:text-sm max-w-[175px] truncate" title={apt.treatment.name}>
                                                            {apt.treatment.name}
                                                        </span>
                                                        <span className="text-[10px] text-[#8A5E00] font-bold bg-[#FFFDF2] px-1.5 py-0.5 rounded border border-[#EADBC1] shrink-0">
                                                            {formatPKR(apt.price || apt.treatment.price)}
                                                        </span>
                                                        {apt.sessionNumber ? (
                                                            <span className="inline-flex items-center text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700 border border-blue-200/90 shadow-2xs shrink-0">
                                                                S{apt.sessionNumber}{apt.patientTreatment?.totalSessions ? `/${apt.patientTreatment.totalSessions}` : ""}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                    {apt.doctor?.name && (
                                                        <div className="text-[11px] font-semibold text-[#8A5E00] mt-0.5 truncate max-w-[220px]">
                                                            {apt.doctor.name}
                                                        </div>
                                                    )}
                                                </td>

                                                {/* 4. Appointment Date (Shifted Left) */}
                                                <td className="px-2.5 py-2.5 whitespace-nowrap text-xs font-semibold text-[#404040]">
                                                    <div className="flex items-center gap-1">
                                                        <span>{formatDate(start)}</span>
                                                        {bucket === "today" && (
                                                            <span className="text-[9px] text-emerald-800 font-extrabold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                                                Today
                                                            </span>
                                                        )}
                                                        {bucket === "tomorrow" && (
                                                            <span className="text-[9px] text-[#8A5E00] font-extrabold bg-[#FFFDF2] px-1.5 py-0.2 rounded border border-[#EADBC1]">
                                                                Tomorrow
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                {/* 5. Appointment Time & Duration (Single Line) */}
                                                <td className="px-2.5 py-2.5 whitespace-nowrap text-[#404040]">
                                                    <div className="flex items-center gap-1">
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFFDF2] border border-[#EADBC1]/90 text-[#111111] font-black text-xs shadow-2xs">
                                                            <AccessTimeOutlinedIcon sx={{ fontSize: 12 }} className="text-[#8A5E00]" />
                                                            {formatTime(start)}
                                                        </span>
                                                        <span className="text-[10px] font-bold text-[#666666] bg-[#F5F3EE] px-1.5 py-0.5 rounded border border-[#E7E2D8]">
                                                            {apt.endTime ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000)) : apt.treatment.durationMin}m
                                                        </span>
                                                    </div>
                                                </td>

                                                {/* 6. Status (Single Line) */}
                                                <td className="px-2.5 py-2.5 whitespace-nowrap">
                                                    <StatusBadge status={apt.status} />
                                                </td>

                                                {/* 7. Action Controls (Strict Single-Line Horizontal Row) */}
                                                <td className="pl-2.5 pr-4 py-2.5 whitespace-nowrap text-right">
                                                    <div
                                                        onClick={(e) => e.stopPropagation()}
                                                        className="inline-flex items-center justify-end gap-1.5"
                                                    >

                                                        {["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(apt.status) && (
                                                            <>
                                                                {(!isPastDate || userRole === "ADMIN") && (
                                                                    <button
                                                                        onClick={() => {
                                                                            if (isPastDate) {
                                                                                setAdminConfirmPastApt(apt);
                                                                            } else {
                                                                                setCheckoutApt(apt);
                                                                                setAmountValue("");
                                                                                setDiscountPercent("0");
                                                                            }
                                                                        }}
                                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                                        title="Check Out & Bill Patient"
                                                                        disabled={checkingOutId === apt.id}
                                                                    >
                                                                        {checkingOutId === apt.id ? <AutorenewOutlinedIcon sx={{ fontSize: 13 }} className="animate-spin" /> : <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 13 }} />}
                                                                        <span>Check Out</span>
                                                                    </button>
                                                                )}
                                                            </>
                                                        )}

                                                        {apt.status === "COMPLETED" && (!apt.amountPaid || apt.amountPaid === 0) && (
                                                            <button
                                                                onClick={() => {
                                                                    setCheckoutApt(apt);
                                                                    setAmountValue("");
                                                                    setDiscountPercent("0");
                                                                }}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                                                title="Doctor completed visit — collect payment & print receipt"
                                                                disabled={checkingOutId === apt.id}
                                                            >
                                                                <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 13 }} />
                                                                <span>Collect Payment</span>
                                                            </button>
                                                        )}

                                                        {apt.status === "COMPLETED" && (
                                                            <>
                                                                <button
                                                                    onClick={() => setPrecautionsApt(apt)}
                                                                    className="p-1 rounded-lg hover:bg-emerald-50 text-emerald-700 transition-colors cursor-pointer"
                                                                    title="Send WhatsApp Precautions"
                                                                >
                                                                    <WhatsAppIcon sx={{ fontSize: 15 }} className="text-emerald-600" />
                                                                </button>
                                                                <button
                                                                    onClick={() => setReceiptApt(apt)}
                                                                    className="p-1 rounded-lg hover:bg-[#FFFDF2] text-[#8A5E00] transition-colors cursor-pointer"
                                                                    title="Download Receipt"
                                                                >
                                                                    <ReceiptLongOutlinedIcon sx={{ fontSize: 15 }} />
                                                                </button>
                                                            </>
                                                        )}

                                                        {!["CANCELLED", "COMPLETED", "Not_Visited"].includes(apt.status) && (
                                                            <button
                                                                onClick={() => setExtendApt(apt)}
                                                                className="p-1.5 rounded-xl hover:bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] transition-colors cursor-pointer"
                                                                title="Extend visit"
                                                                aria-label="Extend visit"
                                                            >
                                                                <MoreTimeOutlinedIcon sx={{ fontSize: 15 }} />
                                                            </button>
                                                        )}
                                                        {["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) && getAptBucket(apt.startTime) === "today" && (
                                                            <button
                                                            onClick={() => handleStatusChange(apt.id, "ARRIVED")}
                                                            className="p-1 rounded-lg border border-[#EADBC1] hover:bg-[#FFFDF2] text-[#8A5E00] transition-colors cursor-pointer disabled:opacity-50"
                                                            title="Mark arrived"
                                                            aria-label="Mark arrived"
                                                            disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                        >
                                                            <HowToRegOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                        )}
                                                        {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED") && (
                                                            <button
                                                            onClick={() => setRescheduleApt(apt)}
                                                            className="p-1 rounded-lg border border-[#E7E2D8] hover:bg-[#F5F3EE] text-[#404040] transition-colors cursor-pointer disabled:opacity-50"
                                                            title="Reschedule Appointment"
                                                            aria-label="Reschedule Appointment"
                                                            disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                        >
                                                            <RefreshOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                        )}
                                                        {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED") && new Date(apt.startTime) <= new Date() && (
                                                            <button
                                                            onClick={() => setConfirmMissedId(apt.id)}
                                                            className="p-1 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-600 transition-colors cursor-pointer disabled:opacity-50"
                                                            title="Mark as Missed"
                                                            aria-label="Mark as Missed"
                                                            disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                        >
                                                            <PersonOffOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                        )}
                                                        {(["SCHEDULED", "CONFIRMED", "RESCHEDULED"].includes(apt.status) || apt.status === "ARRIVED" || apt.status === "IN_PROGRESS") && (
                                                            <button
                                                            onClick={() => setConfirmCancelId(apt.id)}
                                                            className="p-1 rounded-lg border border-red-200 hover:bg-red-50 text-red-600 transition-colors cursor-pointer disabled:opacity-50"
                                                            title="Cancel Appointment"
                                                            aria-label="Cancel Appointment"
                                                            disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                        >
                                                            <DeleteOutlineOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                        )}
                                                        {apt.status === "Not_Visited" && (
                                                            <button
                                                            onClick={() => handleStatusChange(apt.id, "SCHEDULED")}
                                                            className="p-1 rounded-lg border border-[#EADBC1] hover:bg-[#FFFDF2] text-[#8A5E00] transition-colors cursor-pointer disabled:opacity-50"
                                                            title="Undo missed"
                                                            aria-label="Undo missed"
                                                            disabled={checkingOutId === apt.id || cancellingId === apt.id}
                                                        >
                                                            <UndoOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </button>
                                                        )}                                                    </div>
                                                </td>
                                            </tr>
                                        </Fragment>
                                    );
                                })}
                                {paged.length === 0 && (
                                    <tr><td colSpan={6} className="py-0"><EmptyState icon={EventBusyOutlinedIcon} title="No Appointments Found" description="No appointments match your current filters. Try adjusting your search or status filter." /></td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    <div className="flex flex-col sm:flex-row items-center justify-between px-4 sm:px-5 py-3.5 border-t border-[#E7E2D8] bg-[#FAFAF9] gap-3">
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                            <p className="text-xs sm:text-sm text-[#525252]">
                                Showing <strong className="text-[#111111]">{sorted.length > 0 ? (page - 1) * perPage + 1 : 0}</strong>–<strong className="text-[#111111]">{Math.min(page * perPage, sorted.length)}</strong> of <strong className="text-[#111111]">{sorted.length}</strong>
                            </p>
                            <div className="flex items-center gap-1 text-xs text-[#666666]">
                                <span>Per page:</span>
                                {[10, 25, 50, 100].map((size) => (
                                    <button
                                        key={size}
                                        onClick={() => { setPerPage(size); setPage(1); }}
                                        className={`px-2 py-0.5 rounded text-xs transition-colors cursor-pointer ${perPage === size ? "bg-[#FFFDF2] text-[#8A5E00] font-bold border border-[#EADBC1]" : "text-[#666666] hover:text-[#111111]"}`}
                                    >
                                        {size}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {totalPages > 1 && (
                            <div className="flex items-center gap-1">
                                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} className="border-[#E7E2D8] text-[#404040] hover:bg-[#F5F3EE] cursor-pointer">
                                    <ChevronLeftOutlinedIcon className="size-4" />
                                </Button>
                                {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => (
                                    <Button key={i} variant={page === i + 1 ? "default" : "outline"} size="sm" onClick={() => setPage(i + 1)} className={`cursor-pointer ${page === i + 1 ? "bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold border-0" : "border-[#E7E2D8] text-[#404040] hover:bg-[#F5F3EE]"}`}>
                                        {i + 1}
                                    </Button>
                                ))}
                                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="border-[#E7E2D8] text-[#404040] hover:bg-[#F5F3EE] cursor-pointer">
                                    <ChevronRightOutlinedIcon className="size-4" />
                                </Button>
                            </div>
                        )}
                    </div>
                </div>

            {/* Screen 2: Encounter Dossier Dialog */}
            <Dialog open={!!detailId} onOpenChange={() => setDetailId(null)}>
                <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto bg-white border border-[#E7E2D8] text-[#111111] shadow-2xl rounded-3xl p-5 sm:p-7">
                    <DialogHeader className="border-b border-[#F0ECE3] pb-4 pr-10">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2 text-xs font-bold text-[#666666] mb-1">
                                    <span>Appointments List</span>
                                    <span>&gt;</span>
                                    <span className="text-[#8A5E00]">Encounter Dossier</span>
                                </div>
                                <DialogTitle className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight flex items-center gap-2">
                                    <span>Appointment Details</span>
                                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#F5F3EE] text-[#525252] border border-[#E7E2D8]">
                                        #{selectedApt?.id.slice(-6).toUpperCase()}
                                    </span>
                                </DialogTitle>
                            </div>

                            {selectedApt && (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-[#666666]">Status:</span>
                                    <StatusBadge status={selectedApt.status} />
                                </div>
                            )}
                        </div>
                    </DialogHeader>

                    {selectedApt && (
                        <div className="space-y-4">
                            <MedicalAlertBanner alerts={selectedApt.patient?.medicalAlerts} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#FAFAF9] p-4 rounded-xl border border-[#EADBC1]">
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Patient</p><p className="font-semibold text-[#111111]">{selectedApt.guestName || selectedApt.patient?.name || "Unknown"}</p></div>
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Phone</p><p className="font-semibold text-[#111111]">{selectedApt.guestPhone || selectedApt.patient?.phone || "—"}</p></div>
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Treatment</p><p className="font-semibold text-[#111111]">{selectedApt.treatment.name}</p></div>
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Duration</p><p className="font-semibold text-[#111111]">{selectedApt.endTime ? Math.max(5, Math.round((new Date(selectedApt.endTime).getTime() - new Date(selectedApt.startTime).getTime()) / 60000)) : selectedApt.treatment.durationMin} minutes</p></div>
                                <div>
                                    <p className="text-[#666666] text-xs font-semibold uppercase">Date & Time</p>
                                    <p className="font-semibold text-[#111111]">
                                        {formatDate(selectedApt.startTime, "long")}<br />
                                        {formatTime(selectedApt.startTime)} –{" "}
                                        {formatTime(selectedApt.endTime)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[#666666] text-xs font-semibold uppercase">Price</p>
                                    <p className="font-bold text-[#8A5E00]">
                                        {formatPKR(selectedApt.treatment.price)}
                                    </p>
                                </div>
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Status</p><StatusBadge status={selectedApt.status} /></div>
                                <div><p className="text-[#666666] text-xs font-semibold uppercase">Booked By</p><p className="font-semibold text-[#111111]">{selectedApt.bookedBy?.replace("_", " ") || "WEBSITE"}</p></div>
                            </div>
                            {selectedApt.patient?.id && selectedApt.status !== "CANCELLED" && (
                                <div className="flex justify-end gap-2 pt-1">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => {
                                            const apt = selectedApt;
                                            setDetailId(null);
                                            setInvoiceApt(apt);
                                        }}
                                        className="border-[#EADBC1] bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#8A5E00] font-bold text-xs h-9 cursor-pointer"
                                    >
                                        Create Multi-Item Invoice
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {extendApt && (

                <ExtendVisitDialog

                    visit={{

                        id: extendApt.id,

                        startTime: extendApt.startTime,

                        endTime: extendApt.endTime,

                        patientName: extendApt.guestName || extendApt.patient?.name || "Patient",

                        treatmentName: extendApt.treatment.name,

                    }}

                    onClose={() => setExtendApt(null)}

                    onSaved={() => { setExtendApt(null); router.refresh(); }}

                />

            )}


            {/* Reschedule Dialog */}
            {rescheduleApt && (
                <RescheduleDialog
                    appointment={rescheduleApt}
                    open={!!rescheduleApt}
                    onOpenChange={(open) => { if (!open) setRescheduleApt(null); }}
                    onSuccess={handleRescheduleSuccess}
                />
            )}

            {/* Cancel Confirmation Dialog */}
            <AlertDialog open={!!confirmMissedId} onOpenChange={(open) => { if (!open) setConfirmMissedId(null); }}>
                <AlertDialogContent className="rounded-2xl bg-white border-[#EADBC1] text-[#111111] shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-center text-[#111111]">Mark as missed?</AlertDialogTitle>
                        <AlertDialogDescription className="text-center text-[#525252]">
                            This counts as a no-show for the patient. You can undo it with the arrow button on the visit.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="sm:justify-center gap-3">
                        <AlertDialogCancel className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE]">Go Back</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => confirmMissedId && handleStatusChange(confirmMissedId, "Not_Visited")}
                            className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] border-0 font-semibold"
                        >
                            Mark Missed
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={!!confirmCancelId} onOpenChange={(open) => { if (!open) setConfirmCancelId(null); }}>
                <AlertDialogContent className="bg-white border-[#E7E2D8] text-[#111111] shadow-2xl">
                    <AlertDialogHeader>
                        <div className="mx-auto size-12 rounded-full bg-red-50 border border-red-200 flex items-center justify-center mb-2">
                            <WarningAmberOutlinedIcon className="size-6 text-red-600" />
                        </div>
                        <AlertDialogTitle className="text-center text-[#111111]">Cancel Appointment</AlertDialogTitle>
                        <AlertDialogDescription className="text-center text-[#525252]">
                            Are you sure you want to cancel this appointment? This action cannot be undone and the patient will need to rebook.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="sm:justify-center gap-3">
                        <AlertDialogCancel className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE]">Keep Appointment</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => confirmCancelId && handleCancelConfirmed(confirmCancelId)}
                            className="bg-red-600 hover:bg-red-700 text-white border-0 font-semibold"
                        >
                            Yes, Cancel It
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Admin Override Checkout Confirmation */}
            <AlertDialog open={!!adminConfirmPastApt} onOpenChange={(open) => { if (!open) setAdminConfirmPastApt(null); }}>
                <AlertDialogContent className="bg-white border-[#E7E2D8] text-[#111111] shadow-2xl">
                    <AlertDialogHeader>
                        <div className="mx-auto size-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mb-2">
                            <WarningAmberOutlinedIcon className="size-6 text-amber-600" />
                        </div>
                        <AlertDialogTitle className="text-center text-[#111111]">Retroactive Check Out Warning</AlertDialogTitle>
                        <AlertDialogDescription className="text-center text-[#525252]">
                            This appointment was scheduled for a past date (<strong className="text-[#111111]">{adminConfirmPastApt && formatDate(adminConfirmPastApt.startTime)}</strong>).
                            Are you absolutely sure this patient visited on that date but was not checked out in the system? Unattended appointments should be marked as "Missed" instead.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="sm:justify-center gap-3">
                        <AlertDialogCancel className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE]">Go Back</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                if (adminConfirmPastApt) {
                                    setCheckoutApt(adminConfirmPastApt);
                                    setAmountValue("");
                                    setDiscountPercent("0");
                                    setAdminConfirmPastApt(null);
                                }
                            }}
                            className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] border-0 font-semibold"
                        >
                            Yes, Verify & Check Out
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Checkout Dialog */}
            <CheckoutDialog
                apt={checkoutApt}
                amountValue={amountValue}
                setAmountValue={setAmountValue}
                discountPercent={discountPercent}
                setDiscountPercent={setDiscountPercent}
                editablePrice={true}
                submitting={Boolean(checkingOutId)}
                error={checkoutError}
                onClose={() => {
                    setCheckoutApt(null);
                    setCheckoutError(null);
                }}
                onConfirm={async (amount, price, discount, options) => {
                    if (checkoutApt) {
                        const targetApt = checkoutApt;
                        setCheckingOutId(targetApt.id);
                        setCheckoutError(null);
                        try {
                            const result = await checkoutAppointment(targetApt.id, amount, undefined, price, discount, options);
                            if (!result.success) {
                                const msg = result.error || "Failed to process checkout";
                                setCheckoutError(msg);
                                toast.error("Checkout Failed", { description: msg });
                            } else {
                                const updatedApt: Appointment = {
                                    ...targetApt,
                                    status: "COMPLETED",
                                    amountPaid: (targetApt.amountPaid || 0) + amount,
                                    price: price,
                                    discount: discount,
                                    patientTreatment: targetApt.patientTreatment
                                        ? {
                                            ...targetApt.patientTreatment,
                                            payments: [
                                                ...(targetApt.patientTreatment.payments || []),
                                                ...(amount > 0
                                                    ? [
                                                        {
                                                            id: `temp-${Date.now()}`,
                                                            date: new Date().toISOString(),
                                                            method: options?.paymentMethod || "CASH",
                                                            amount,
                                                        },
                                                    ]
                                                    : []),
                                            ],
                                        }
                                        : options?.packageCost
                                            ? {
                                                id: "new-plan",
                                                totalCost: options.packageCost,
                                                totalSessions: options.totalSessions ?? 1,
                                                clinicalStatus: "IN_PROGRESS",
                                                financialStatus:
                                                    amount >= options.packageCost ? "FULLY_PAID" : "PARTIAL",
                                                payments:
                                                    amount > 0
                                                        ? [
                                                            {
                                                                id: `temp-${Date.now()}`,
                                                                date: new Date().toISOString(),
                                                                method: options?.paymentMethod || "CASH",
                                                                amount,
                                                            },
                                                        ]
                                                        : [],
                                            }
                                            : targetApt.patientTreatment,
                                };
                                setAppointments((prev) =>
                                    prev.map((a) => (a.id === targetApt.id ? updatedApt : a))
                                );
                                setCheckoutApt(null);
                                setCheckoutError(null);
                                toast.success(result.message || "Checked Out", {
                                    description: `Rs. ${amount.toLocaleString()} recorded for visit.`,
                                });
                                router.refresh();
                                setAutoPrintReceipt(Boolean(options?.printReceipt));
                                setReceiptApt(updatedApt);
                            }
                        } catch {
                            const msg = "Something went wrong. Please try again.";
                            setCheckoutError(msg);
                            toast.error("Checkout Failed", { description: msg });
                        } finally {
                            setCheckingOutId(null);
                        }
                    }
                }}
            />

            {/* Multi-Item Create Invoice Dialog */}
            {invoiceApt && invoiceApt.patient?.id && (
                <CreateInvoiceModal
                    open={!!invoiceApt}
                    onOpenChange={(open) => {
                        if (!open) setInvoiceApt(null);
                    }}
                    patient={{
                        id: invoiceApt.patient.id,
                        name: invoiceApt.guestName || invoiceApt.patient.name || "Patient",
                        phone: invoiceApt.guestPhone || invoiceApt.patient.phone,
                        patientCode: invoiceApt.patient.patientCode,
                    }}
                    appointmentContext={{
                        id: invoiceApt.id,
                        treatmentId: invoiceApt.treatment?.id,
                        treatmentName: invoiceApt.treatment?.name,
                        price: invoiceApt.price || invoiceApt.treatment?.price || 0,
                        doctorId: invoiceApt.doctor?.id || null,
                    }}
                    isAdmin={userRole === "ADMIN"}
                    onCreated={(inv, shouldPrint) => {
                        setAppointments((prev) =>
                            prev.map((a) =>
                                a.id === invoiceApt.id
                                    ? {
                                          ...a,
                                          status: "COMPLETED",
                                          price: inv.subTotal,
                                          discount: inv.discount,
                                          amountPaid: inv.paidAmount,
                                      }
                                    : a
                            )
                        );
                        setInvoiceApt(null);
                        setReceiptApt(null);
                        setInvoiceReceiptData(buildInvoiceReceiptData(inv));
                        setAutoPrintReceipt(shouldPrint);
                        router.refresh();
                    }}
                />
            )}

            {/* Receipt Dialog */}
            <ReceiptDialog
                open={!!receiptApt || !!invoiceReceiptData}
                onOpenChange={(open) => {
                    if (!open) {
                        setReceiptApt(null);
                        setInvoiceReceiptData(null);
                        setAutoPrintReceipt(false);
                    }
                }}
                data={invoiceReceiptData || (receiptApt ? buildAppointmentReceiptData(receiptApt) : null)}
                autoPrint={autoPrintReceipt}
            />

            {/* Patient History Dialog */}
            <PatientHistoryDialog
                patientId={historyPatientId}
                open={!!historyPatientId}
                onOpenChange={(open) => { if (!open) setHistoryPatientId(null); }}
            />

            {/* Send Precautions Modal */}
            <SendPrecautionsModal
                appointmentId={precautionsApt?.id || null}
                patientName={precautionsApt?.guestName || precautionsApt?.patient?.name || undefined}
                patientPhone={precautionsApt?.guestPhone || precautionsApt?.patient?.phone}
                treatmentName={precautionsApt?.treatment?.name}
                isOpen={!!precautionsApt}
                onClose={() => setPrecautionsApt(null)}
            />
        </div>
    );
}


