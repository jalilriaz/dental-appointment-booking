"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import CheckCircleOutlineOutlined from "@mui/icons-material/CheckCircleOutlineOutlined";
import PendingActionsOutlined from "@mui/icons-material/PendingActionsOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import ReplayOutlined from "@mui/icons-material/ReplayOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import OpenInNewOutlined from "@mui/icons-material/OpenInNewOutlined";
import { FilterBar, PageHeader, SearchInput, StatCard, StatusBadge } from "@/components/admin/shared";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatKarachiDate, formatPKR, getKarachiDateKey } from "@/lib/format";
import ServerPaginationBar from "@/features/reports/ServerPaginationBar";
import LabOrderDialog from "./LabOrderDialog";
import type { LabOrderRow, LabPatientOption } from "./types";

const UNASSIGNED_LAB = "To be assigned by desk";

function isOrderOverdue(order: LabOrderRow): boolean {
    if (!order.expectedDate) return false;
    if (order.status === "DELIVERED" || order.status === "CANCELLED") return false;
    return getKarachiDateKey(order.expectedDate) < getKarachiDateKey();
}

function getStageIndex(status: string): number {
    switch (status) {
        case "REQUESTED":
            return 1;
        case "SENT":
        case "IN_PROGRESS":
            return 2;
        case "RECEIVED":
            return 3;
        case "DELIVERED":
            return 4;
        default:
            return 0;
    }
}

export default function LabOrdersPanel({
    initialOrders,
    patients,
    doctors = [],
    role,
}: {
    initialOrders: LabOrderRow[];
    patients: LabPatientOption[];
    doctors?: Array<{ id: string; name: string }>;
    role: "ADMIN" | "STAFF" | "DOCTOR";
}) {
    const isAdmin = role === "ADMIN";
    const isDoctor = role === "DOCTOR";
    const canManageDeskStatus = role === "ADMIN" || role === "STAFF";

    const [orders, setOrders] = useState<LabOrderRow[]>(initialOrders);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [editingOrder, setEditingOrder] = useState<LabOrderRow | null>(null);

    // Dispatch modal for REQUESTED -> SENT (lets Reception/Doctor/Admin enter lab vendor + optional lab price)
    const [dispatchTarget, setDispatchTarget] = useState<LabOrderRow | null>(null);
    const [dispatchLabName, setDispatchLabName] = useState("");
    const [dispatchCost, setDispatchCost] = useState("");
    const [dispatchSaving, setDispatchSaving] = useState(false);

    // Receive modal for SENT/IN_PROGRESS -> RECEIVED (lets Reception/Doctor/Admin enter or confirm optional lab price on arrival)
    const [receiveTarget, setReceiveTarget] = useState<LabOrderRow | null>(null);
    const [receiveCost, setReceiveCost] = useState("");
    const [receiveSaving, setReceiveSaving] = useState(false);

    // Quick Lab Price (& Admin vendor) editor
    const [costTarget, setCostTarget] = useState<LabOrderRow | null>(null);
    const [editLabName, setEditLabName] = useState("");
    const [editCost, setEditCost] = useState("");
    const [costSaving, setCostSaving] = useState(false);

    // Remake / Trial Adjustment modal (Doctor or Staff/Admin returning RECEIVED work to IN_PROGRESS)
    const [remakeTarget, setRemakeTarget] = useState<LabOrderRow | null>(null);
    const [remakeReason, setRemakeReason] = useState("");
    const [remakeSaving, setRemakeSaving] = useState(false);

    // Server-side pagination state
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [serverRows, setServerRows] = useState<LabOrderRow[] | null>(null);
    const [serverTotal, setServerTotal] = useState<number | null>(null);
    const [serverTotalPages, setServerTotalPages] = useState<number | null>(null);
    const [tableLoading, setTableLoading] = useState(false);

    const fetchLabPage = async (
        nextPage: number,
        nextSize = pageSize,
        nextStatus = statusFilter,
        nextQuery = query
    ) => {
        setTableLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(nextPage),
                pageSize: String(nextSize),
                status: nextStatus,
            });
            if (nextQuery.trim()) params.set("search", nextQuery.trim());
            const res = await fetch(`/api/lab-orders?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load lab orders");
            const data = await res.json();
            setServerRows(data.items || []);
            setServerTotal(data.total ?? 0);
            setServerTotalPages(data.totalPages ?? 1);
            setPage(data.page ?? nextPage);
            setPageSize(data.pageSize ?? nextSize);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load lab orders");
        } finally {
            setTableLoading(false);
        }
    };

    const overdueCount = useMemo(() => orders.filter(isOrderOverdue).length, [orders]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return orders.filter((o) => {
            if (statusFilter === "OVERDUE") {
                if (!isOrderOverdue(o)) return false;
            } else if (statusFilter !== "ALL" && o.status !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return (
                o.patientName.toLowerCase().includes(q) ||
                (o.patientCode ? String(o.patientCode).includes(q.replace("#", "")) : false) ||
                o.labName.toLowerCase().includes(q) ||
                o.workType.toLowerCase().includes(q) ||
                (o.toothNumbers || "").toLowerCase().includes(q) ||
                (o.linkedTreatmentName || "").toLowerCase().includes(q) ||
                (o.doctorName || "").toLowerCase().includes(q)
            );
        });
    }, [orders, statusFilter, query]);

    const activeTotal = serverTotal ?? filtered.length;
    const activeTotalPages = serverTotalPages ?? Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, activeTotalPages);
    const displayRows = serverRows ?? filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const updateStatus = async (
        id: string,
        status: string,
        extra?: { labName?: string; cost?: number; notes?: string | null },
        customToast?: string
    ) => {
        try {
            const res = await fetch(`/api/lab-orders/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status, ...extra }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setOrders((prev) =>
                prev.map((o) =>
                    o.id === id
                        ? {
                              ...o,
                              status: data.order.status,
                              labName: data.order.labName ?? o.labName,
                              notes: data.order.notes ?? o.notes,
                              cost: data.order.cost ?? o.cost,
                              sentDate: data.order.sentDate ?? o.sentDate,
                              receivedDate: data.order.receivedDate ?? o.receivedDate,
                              deliveredDate: data.order.deliveredDate ?? o.deliveredDate,
                          }
                        : o
                )
            );
            if (serverRows !== null) void fetchLabPage(safePage);
            toast.success(
                customToast ||
                    (status === "DELIVERED"
                        ? "Prosthetic marked as seated / delivered"
                        : `Lab case marked as ${status.toLowerCase().replace("_", " ")}`)
            );
            return true;
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update lab status");
            return false;
        }
    };

    const handleOpenDispatch = (order: LabOrderRow) => {
        setDispatchTarget(order);
        setDispatchLabName(order.labName === UNASSIGNED_LAB ? "" : order.labName);
        setDispatchCost(order.cost > 0 ? String(order.cost) : "");
    };

    const handleConfirmDispatch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!dispatchTarget) return;
        const cleanLab = dispatchLabName.trim();
        if (cleanLab.length < 2) {
            toast.error("Enter the dental lab name before dispatching");
            return;
        }
        setDispatchSaving(true);
        const parsedCost =
            dispatchCost.trim() === "" ? undefined : Math.max(0, Math.round(Number(dispatchCost) || 0));
        const ok = await updateStatus(
            dispatchTarget.id,
            "SENT",
            {
                labName: cleanLab,
                ...(parsedCost !== undefined ? { cost: parsedCost } : {}),
            },
            `Dispatched to ${cleanLab}`
        );
        setDispatchSaving(false);
        if (ok) setDispatchTarget(null);
    };

    const handleOpenReceive = (order: LabOrderRow) => {
        setReceiveTarget(order);
        setReceiveCost(order.cost > 0 ? String(order.cost) : "");
    };

    const handleConfirmReceive = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!receiveTarget) return;
        setReceiveSaving(true);
        const parsedCost =
            receiveCost.trim() === "" ? undefined : Math.max(0, Math.round(Number(receiveCost) || 0));
        const ok = await updateStatus(
            receiveTarget.id,
            "RECEIVED",
            parsedCost !== undefined ? { cost: parsedCost } : undefined,
            "Lab work marked received at clinic"
        );
        setReceiveSaving(false);
        if (ok) setReceiveTarget(null);
    };

    const handleConfirmRemake = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!remakeTarget) return;
        if (remakeReason.trim().length < 3) {
            toast.error("Please enter a brief trial / adjustment note for the lab");
            return;
        }
        setRemakeSaving(true);
        const mergedNotes = remakeTarget.notes
            ? `${remakeTarget.notes} | Adjustment: ${remakeReason.trim()}`
            : `Adjustment: ${remakeReason.trim()}`;
        const ok = await updateStatus(
            remakeTarget.id,
            "IN_PROGRESS",
            { notes: mergedNotes.slice(0, 500) },
            "Returned to lab for trial adjustment / remake"
        );
        setRemakeSaving(false);
        if (ok) {
            setRemakeTarget(null);
            setRemakeReason("");
        }
    };

    const handleOpenCostEdit = (order: LabOrderRow) => {
        setCostTarget(order);
        setEditLabName(order.labName === UNASSIGNED_LAB ? "" : order.labName);
        setEditCost(order.cost > 0 ? String(order.cost) : "");
    };

    const handleSaveCostEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!costTarget) return;
        setCostSaving(true);
        try {
            const canEditVendor =
                isAdmin || costTarget.status === "REQUESTED" || costTarget.labName === UNASSIGNED_LAB;
            const normalizedCost =
                editCost.trim() === "" ? 0 : Math.max(0, Math.round(Number(editCost) || 0));
            const res = await fetch(`/api/lab-orders/${costTarget.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(canEditVendor && editLabName.trim().length >= 2
                        ? { labName: editLabName.trim() }
                        : {}),
                    cost: normalizedCost,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setOrders((prev) =>
                prev.map((o) =>
                    o.id === costTarget.id
                        ? { ...o, labName: data.order.labName ?? o.labName, cost: data.order.cost ?? normalizedCost }
                        : o
                )
            );
            if (serverRows !== null) void fetchLabPage(safePage);
            toast.success("Lab price updated");
            setCostTarget(null);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Update failed");
        } finally {
            setCostSaving(false);
        }
    };

    const requestedCount = orders.filter((o) => o.status === "REQUESTED").length;
    const inLab = orders.filter((o) => o.status === "SENT" || o.status === "IN_PROGRESS").length;
    const received = orders.filter((o) => o.status === "RECEIVED").length;
    const delivered = orders.filter((o) => o.status === "DELIVERED").length;

    const colSpan = isDoctor ? 5 : 6;

    const getPatientProfileHref = (patientId: string): string | null => {
        if (isDoctor) return `/doctor/patients/${patientId}`;
        if (isAdmin) return `/admin/patients/${patientId}`;
        return null;
    };

    const filterOptions = [
        { value: "ALL", label: "All orders", count: orders.length },
        { value: "REQUESTED", label: "Requested", count: requestedCount },
        { value: "SENT", label: "Sent", count: orders.filter((o) => o.status === "SENT").length },
        { value: "IN_PROGRESS", label: "In progress", count: orders.filter((o) => o.status === "IN_PROGRESS").length },
        { value: "RECEIVED", label: "Ready at clinic", count: received },
        { value: "DELIVERED", label: "Seated / Delivered", count: delivered },
        ...(overdueCount > 0 ? [{ value: "OVERDUE", label: "Overdue", count: overdueCount }] : []),
    ];

    return (
        <div className="space-y-6">
            <PageHeader
                title={isDoctor ? "My lab requests" : "Dental lab order tracking"}
                subtitle={
                    isDoctor
                        ? "Request crowns, implant prosthetics, veneers, and aligners for your patients and confirm chairside seating."
                        : "Track crowns, bridges, aligners, and prosthetics from doctor request to chairside patient seating."
                }
                actions={
                    <button
                        type="button"
                        onClick={() => {
                            setEditingOrder(null);
                            setOpen(true);
                        }}
                        disabled={patients.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer disabled:opacity-50 shadow-xs"
                    >
                        <AddOutlined sx={{ fontSize: 16 }} />
                        <span>{isDoctor ? "Request lab work" : "New lab order"}</span>
                    </button>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Pending dispatch" value={requestedCount} icon={<PendingActionsOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard label="At lab (active)" value={inLab} icon={<BiotechOutlined sx={{ fontSize: 18 }} />} iconTone="sky" />
                <StatCard label="Ready at clinic" value={received} icon={<LocalShippingOutlined sx={{ fontSize: 18 }} />} iconTone="teal" />
                <StatCard label="Seated / Delivered" value={delivered} icon={<CheckCircleOutlineOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
            </div>

            <FilterBar
                options={filterOptions}
                value={statusFilter}
                onChange={(next) => {
                    setStatusFilter(next);
                    void fetchLabPage(1, pageSize, next, query);
                }}
                rightSlot={
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                        <SearchInput
                            value={query}
                            onChange={(val) => {
                                setQuery(val);
                                if (!val.trim() && serverRows !== null) {
                                    void fetchLabPage(1, pageSize, statusFilter, "");
                                }
                            }}
                            placeholder="Search patient, #code, tooth, shade, lab..."
                            className="w-full sm:w-80"
                        />
                        <button
                            type="button"
                            disabled={tableLoading}
                            onClick={() => fetchLabPage(1, pageSize, statusFilter, query)}
                            className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                            Search
                        </button>
                    </div>
                }
            />

            <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#525252] font-semibold">
                        <tr>
                            <th className="px-4 py-3">Patient &amp; Case</th>
                            <th className="px-4 py-3">Prosthetic Work &amp; Lab</th>
                            <th className="px-4 py-3">Timeline &amp; Due</th>
                            {!isDoctor && <th className="px-4 py-3 text-right">Lab price</th>}
                            <th className="px-4 py-3">Stage</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {displayRows.length === 0 ? (
                            <tr>
                                <td colSpan={colSpan} className="py-10 text-center text-[#666666]">
                                    No lab orders match this filter.
                                </td>
                            </tr>
                        ) : (
                            displayRows.map((o) => {
                                const overdue = isOrderOverdue(o);
                                const stageIdx = getStageIndex(o.status);
                                const profileHref = getPatientProfileHref(o.patientId);

                                return (
                                    <tr
                                        key={o.id}
                                        className={`hover:bg-[#FAFAF9]/70 transition-colors ${
                                            overdue ? "bg-amber-50/30" : ""
                                        }`}
                                    >
                                        {/* 1. Patient & Linked Treatment */}
                                        <td className="px-4 py-3.5 align-top">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                {profileHref ? (
                                                    <Link
                                                        href={profileHref}
                                                        className="font-bold text-[#111111] hover:text-[#111111] inline-flex items-center gap-1 group"
                                                    >
                                                        <span>{o.patientName}</span>
                                                        <OpenInNewOutlined
                                                            sx={{ fontSize: 12 }}
                                                            className="text-[#737373] group-hover:text-[#111111]"
                                                        />
                                                    </Link>
                                                ) : (
                                                    <span className="font-bold text-[#111111]">{o.patientName}</span>
                                                )}
                                                {o.patientCode && (
                                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#F5F3EE] text-[#525252] border border-[#E7E2D8]">
                                                        #{o.patientCode}
                                                    </span>
                                                )}
                                            </div>
                                            {o.linkedTreatmentName && (
                                                <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                                                    Case: {o.linkedTreatmentName}
                                                </p>
                                            )}
                                            {o.doctorName && (
                                                <p className="text-[11px] text-[#8A5E00] font-medium mt-0.5">
                                                    {o.doctorName.startsWith("Dr.") ? o.doctorName : `Dr. ${o.doctorName}`}
                                                </p>
                                            )}
                                        </td>

                                        {/* 2. Work Specs, Tooth, Shade & Notes */}
                                        <td className="px-4 py-3.5 align-top">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="font-bold text-[#111111]">{o.workType}</span>
                                                {o.toothNumbers && (
                                                    <span className="px-2 py-0.5 rounded-md bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] font-bold text-[10px]">
                                                        Tooth {o.toothNumbers}
                                                    </span>
                                                )}
                                                {o.shade && (
                                                    <span className="px-2 py-0.5 rounded-md bg-[#F5F3EE] text-[#404040] border border-[#E7E2D8] font-bold text-[10px]">
                                                        Shade {o.shade}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-[#525252] font-medium mt-1">
                                                Lab: <span className="font-semibold">{o.labName}</span>
                                            </p>
                                            {o.notes && (
                                                <p className="text-[11px] text-[#666666] mt-0.5 max-w-xs leading-snug">
                                                    {o.notes}
                                                </p>
                                            )}
                                        </td>

                                        {/* 3. Dates & Overdue Indicator */}
                                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                                            <div className="space-y-0.5">
                                                <p className="text-[#262626] font-semibold">
                                                    Due:{" "}
                                                    {o.expectedDate ? formatKarachiDate(o.expectedDate, "short") : "Not set"}
                                                </p>
                                                <p className="text-[10px] text-[#666666]">
                                                    {o.status === "REQUESTED" ? "Requested" : "Sent"}:{" "}
                                                    {formatKarachiDate(o.sentDate, "short")}
                                                </p>
                                                {o.receivedDate && (
                                                    <p className="text-[10px] text-[#8A5E00] font-semibold">
                                                        Rcvd: {formatKarachiDate(o.receivedDate, "short")}
                                                    </p>
                                                )}
                                                {o.deliveredDate && (
                                                    <p className="text-[10px] text-emerald-700 font-semibold">
                                                        Seated: {formatKarachiDate(o.deliveredDate, "short")}
                                                    </p>
                                                )}
                                                {overdue && (
                                                    <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                                                        <WarningAmberOutlined sx={{ fontSize: 11 }} />
                                                        <span>Overdue</span>
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* 4. Optional Lab Price */}
                                        {!isDoctor && (
                                            <td className="px-4 py-3.5 align-top text-right font-semibold whitespace-nowrap">
                                                {o.status === "CANCELLED" ? (
                                                    <span className="text-[#737373]">—</span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenCostEdit(o)}
                                                        className={`inline-flex items-center gap-1 cursor-pointer ${
                                                            o.cost > 0
                                                                ? "text-[#111111] hover:text-[#111111]"
                                                                : "text-[#8A5E00] hover:text-[#111111] text-[11px]"
                                                        }`}
                                                        title="Add or update optional lab price"
                                                    >
                                                        <span>{o.cost > 0 ? formatPKR(o.cost) : "+ Add price"}</span>
                                                        <EditOutlined sx={{ fontSize: 13 }} className="text-[#737373]" />
                                                    </button>
                                                )}
                                            </td>
                                        )}

                                        {/* 5. Status & 4-Step Visual Progress */}
                                        <td className="px-4 py-3.5 align-top">
                                            <div className="space-y-1.5">
                                                <StatusBadge status={o.status} />
                                                {stageIdx > 0 && (
                                                    <div
                                                        className="flex items-center gap-1 w-24"
                                                        title="Stage: Requested → Sent → At Clinic → Seated"
                                                    >
                                                        {[1, 2, 3, 4].map((step) => (
                                                            <span
                                                                key={step}
                                                                className={`h-1.5 flex-1 rounded-full ${
                                                                    step <= stageIdx
                                                                        ? stageIdx === 4
                                                                            ? "bg-emerald-500"
                                                                            : "bg-[#0A0A0A]"
                                                                        : "bg-[#E7E2D8]"
                                                                }`}
                                                            />
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </td>

                                        {/* 6. Role-Aware Clinical & Reception Actions */}
                                        <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                                                {/* DOCTOR ACTIONS */}
                                                {isDoctor && o.status === "REQUESTED" && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenDispatch(o)}
                                                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                                                        >
                                                            Dispatch
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingOrder(o);
                                                                setOpen(true);
                                                            }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] text-[#404040] font-semibold cursor-pointer"
                                                        >
                                                            <EditOutlined sx={{ fontSize: 13 }} />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateStatus(o.id, "CANCELLED", undefined, "Lab request cancelled")
                                                            }
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer"
                                                        >
                                                            <CloseOutlined sx={{ fontSize: 13 }} />
                                                            <span>Cancel</span>
                                                        </button>
                                                    </>
                                                )}

                                                {isDoctor && (o.status === "SENT" || o.status === "IN_PROGRESS") && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenReceive(o)}
                                                        className="px-2.5 py-1 rounded-lg border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] font-semibold cursor-pointer"
                                                    >
                                                        Mark received
                                                    </button>
                                                )}

                                                {isDoctor && o.status === "RECEIVED" && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateStatus(
                                                                    o.id,
                                                                    "DELIVERED",
                                                                    undefined,
                                                                    "Prosthetic marked seated in patient mouth"
                                                                )
                                                            }
                                                            className="px-2.5 py-1 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer"
                                                        >
                                                            Mark seated
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRemakeTarget(o);
                                                                setRemakeReason("");
                                                            }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                                                        >
                                                            <ReplayOutlined sx={{ fontSize: 13 }} />
                                                            <span>Adjustment</span>
                                                        </button>
                                                    </>
                                                )}

                                                {/* RECEPTION / ADMIN ACTIONS */}
                                                {canManageDeskStatus && o.status === "REQUESTED" && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenDispatch(o)}
                                                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                                                        >
                                                            Dispatch to lab
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingOrder(o);
                                                                setOpen(true);
                                                            }}
                                                            className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9] cursor-pointer"
                                                            title="Edit specifications"
                                                        >
                                                            <EditOutlined sx={{ fontSize: 14 }} />
                                                        </button>
                                                    </>
                                                )}

                                                {canManageDeskStatus && (o.status === "SENT" || o.status === "IN_PROGRESS") && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenReceive(o)}
                                                            className="px-2.5 py-1 rounded-lg border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] font-semibold cursor-pointer"
                                                        >
                                                            Mark received
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setEditingOrder(o);
                                                                setOpen(true);
                                                            }}
                                                            className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9] cursor-pointer"
                                                            title="Edit specifications"
                                                        >
                                                            <EditOutlined sx={{ fontSize: 14 }} />
                                                        </button>
                                                    </>
                                                )}

                                                {canManageDeskStatus && o.status === "RECEIVED" && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => updateStatus(o.id, "DELIVERED")}
                                                            className="px-2.5 py-1 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer"
                                                        >
                                                            Mark seated
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRemakeTarget(o);
                                                                setRemakeReason("");
                                                            }}
                                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                                                            title="Return to lab for trial adjustment or remake"
                                                        >
                                                            <ReplayOutlined sx={{ fontSize: 13 }} />
                                                            <span>Remake</span>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
                </div>
                <ServerPaginationBar
                    page={safePage}
                    pageSize={pageSize}
                    total={activeTotal}
                    totalPages={activeTotalPages}
                    loading={tableLoading}
                    onPageChange={(p) => fetchLabPage(p)}
                    onPageSizeChange={(sz) => fetchLabPage(1, sz)}
                />
            </div>

            <LabOrderDialog
                open={open}
                onOpenChange={(v) => {
                    setOpen(v);
                    if (!v) setEditingOrder(null);
                }}
                role={role}
                patients={patients}
                doctors={doctors}
                editOrder={editingOrder}
                onCreated={(row) => {
                    setOrders((p) => [row, ...p]);
                    if (serverRows !== null) void fetchLabPage(1);
                }}
                onUpdated={(updated) => {
                    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                    if (serverRows !== null) void fetchLabPage(safePage);
                }}
            />

            {/* Dispatch Requested Lab Order Modal (Reception / Admin) */}
            <Dialog open={Boolean(dispatchTarget)} onOpenChange={(v) => !v && setDispatchTarget(null)}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle>Dispatch lab order to vendor</DialogTitle>
                    </DialogHeader>
                    {dispatchTarget && (
                        <form onSubmit={handleConfirmDispatch} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-[#FAFAF9] border border-[#E7E2D8] p-3 space-y-0.5">
                                <p className="font-bold text-[#111111]">{dispatchTarget.patientName}</p>
                                <p className="text-[#525252]">
                                    {dispatchTarget.workType}
                                    {dispatchTarget.toothNumbers ? ` · ${dispatchTarget.toothNumbers}` : ""}
                                    {dispatchTarget.shade ? ` (${dispatchTarget.shade})` : ""}
                                </p>
                                {dispatchTarget.notes && (
                                    <p className="text-[#666666]">Notes: {dispatchTarget.notes}</p>
                                )}
                            </div>
                            <div>
                                <Label>Dental lab name <span className="text-rose-500">*</span></Label>
                                <Input
                                    required
                                    value={dispatchLabName}
                                    onChange={(e) => setDispatchLabName(e.target.value)}
                                    placeholder="e.g. Precision Ceramics Lab"
                                    className="mt-1"
                                />
                            </div>
                            <div>
                                <Label>
                                    Lab price (PKR) <span className="text-[#737373] font-normal">(Optional)</span>
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={dispatchCost}
                                    onChange={(e) => setDispatchCost(e.target.value)}
                                    placeholder="Optional — leave blank to add on receive"
                                    className="mt-1"
                                />
                                <p className="text-[11px] text-[#666666] mt-1">
                                    Leave empty if the lab bill will arrive when the prosthetic is delivered.
                                </p>
                            </div>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setDispatchTarget(null)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={dispatchSaving}
                                    className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {dispatchSaving ? "Updating..." : "Mark as Sent"}
                                </button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Trial Adjustment / Remake Return Modal */}
            <Dialog open={Boolean(remakeTarget)} onOpenChange={(v) => !v && setRemakeTarget(null)}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle>Return prosthetic for adjustment / remake</DialogTitle>
                    </DialogHeader>
                    {remakeTarget && (
                        <form onSubmit={handleConfirmRemake} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 space-y-0.5">
                                <p className="font-bold text-[#111111]">{remakeTarget.patientName}</p>
                                <p className="text-[#404040]">
                                    {remakeTarget.workType}
                                    {remakeTarget.toothNumbers ? ` · ${remakeTarget.toothNumbers}` : ""}
                                    {remakeTarget.shade ? ` (${remakeTarget.shade})` : ""}
                                </p>
                            </div>
                            <div className="space-y-1">
                                <Label className="font-bold text-[#262626]">
                                    Clinical adjustment instructions <span className="text-rose-500">*</span>
                                </Label>
                                <Textarea
                                    required
                                    value={remakeReason}
                                    onChange={(e) => setRemakeReason(e.target.value)}
                                    placeholder="e.g. High occlusal contact on mesial cusp, tighten proximal contact, adjust shade to A2..."
                                    className="min-h-[80px] resize-none text-xs"
                                />
                            </div>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setRemakeTarget(null)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={remakeSaving}
                                    className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {remakeSaving ? "Updating..." : "Return to Lab"}
                                </button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Receive Lab Work Modal (Reception / Doctor / Admin — Optional Lab Price Entry) */}
            <Dialog open={Boolean(receiveTarget)} onOpenChange={(v) => !v && setReceiveTarget(null)}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle>Receive lab order at clinic</DialogTitle>
                    </DialogHeader>
                    {receiveTarget && (
                        <form onSubmit={handleConfirmReceive} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-[#FFFDF2] border border-[#EADBC1] p-3 space-y-0.5">
                                <p className="font-bold text-[#111111]">{receiveTarget.patientName}</p>
                                <p className="text-[#404040]">
                                    {receiveTarget.workType}
                                    {receiveTarget.toothNumbers ? ` · ${receiveTarget.toothNumbers}` : ""}
                                    {receiveTarget.shade ? ` (${receiveTarget.shade})` : ""}
                                </p>
                                <p className="text-[#525252]">
                                    Vendor: <span className="font-semibold">{receiveTarget.labName}</span>
                                </p>
                            </div>
                            <div>
                                <Label>
                                    Lab price (PKR) <span className="text-[#737373] font-normal">(Optional)</span>
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={receiveCost}
                                    onChange={(e) => setReceiveCost(e.target.value)}
                                    placeholder="Optional — enter lab bill amount (PKR)"
                                    className="mt-1"
                                    autoFocus
                                />
                                <p className="text-[11px] text-[#666666] mt-1">
                                    {receiveTarget.cost > 0
                                        ? "Pre-filled from dispatch — keep as-is or update if the final lab invoice changed."
                                        : "Optional: enter the lab invoice price now, or leave blank if not billed."}
                                </p>
                            </div>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setReceiveTarget(null)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={receiveSaving}
                                    className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {receiveSaving ? "Saving..." : "Confirm received"}
                                </button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Quick Lab Price (& Vendor) Editor */}
            <Dialog open={Boolean(costTarget)} onOpenChange={(v) => !v && setCostTarget(null)}>
                <DialogContent className="sm:max-w-sm bg-white">
                    <DialogHeader>
                        <DialogTitle>
                            {isAdmin || costTarget?.status === "REQUESTED" || costTarget?.labName === UNASSIGNED_LAB
                                ? "Update lab price & vendor"
                                : "Update optional lab price"}
                        </DialogTitle>
                    </DialogHeader>
                    {costTarget && (
                        <form onSubmit={handleSaveCostEdit} className="space-y-3 text-xs">
                            {(isAdmin ||
                                costTarget.status === "REQUESTED" ||
                                costTarget.labName === UNASSIGNED_LAB) && (
                                <div>
                                    <Label>Dental lab name</Label>
                                    <Input
                                        required={isAdmin}
                                        value={editLabName}
                                        onChange={(e) => setEditLabName(e.target.value)}
                                        placeholder="e.g. Precision Ceramics Lab"
                                        className="mt-1"
                                    />
                                </div>
                            )}
                            <div>
                                <Label>
                                    Lab price (PKR) <span className="text-[#737373] font-normal">(Optional)</span>
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={editCost}
                                    onChange={(e) => setEditCost(e.target.value)}
                                    placeholder="Leave blank for Rs. 0"
                                    className="mt-1"
                                    autoFocus
                                />
                            </div>
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setCostTarget(null)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={costSaving}
                                    className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {costSaving ? "Saving..." : "Save"}
                                </button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
