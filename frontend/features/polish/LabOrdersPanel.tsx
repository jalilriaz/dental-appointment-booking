"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import CheckCircleOutlineOutlined from "@mui/icons-material/CheckCircleOutlineOutlined";
import PendingActionsOutlined from "@mui/icons-material/PendingActionsOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import { FilterBar, PageHeader, SearchInput, StatCard, StatusBadge } from "@/components/admin/shared";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import LabOrderDialog from "./LabOrderDialog";
import type { LabOrderRow } from "./types";

const UNASSIGNED_LAB = "To be assigned by desk";

export default function LabOrdersPanel({
    initialOrders,
    patients,
    doctors = [],
    role,
}: {
    initialOrders: LabOrderRow[];
    patients: Array<{ id: string; name: string; phone: string | null }>;
    doctors?: Array<{ id: string; name: string }>;
    role: "ADMIN" | "STAFF" | "DOCTOR";
}) {
    const isAdmin = role === "ADMIN";
    const isDoctor = role === "DOCTOR";
    const canManageStatus = role === "ADMIN" || role === "STAFF";

    const [orders, setOrders] = useState<LabOrderRow[]>(initialOrders);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);

    // Dispatch modal for REQUESTED -> SENT (lets Reception/Admin enter lab vendor name)
    const [dispatchTarget, setDispatchTarget] = useState<LabOrderRow | null>(null);
    const [dispatchLabName, setDispatchLabName] = useState("");
    const [dispatchCost, setDispatchCost] = useState("0");
    const [dispatchSaving, setDispatchSaving] = useState(false);

    // Admin cost/vendor editor
    const [costTarget, setCostTarget] = useState<LabOrderRow | null>(null);
    const [editLabName, setEditLabName] = useState("");
    const [editCost, setEditCost] = useState("0");
    const [costSaving, setCostSaving] = useState(false);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return orders.filter((o) => {
            if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
            if (!q) return true;
            return (
                o.patientName.toLowerCase().includes(q) ||
                o.labName.toLowerCase().includes(q) ||
                o.workType.toLowerCase().includes(q) ||
                (o.doctorName || "").toLowerCase().includes(q)
            );
        });
    }, [orders, statusFilter, query]);

    const updateStatus = async (id: string, status: string, extra?: { labName?: string; cost?: number }) => {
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
                              cost: isAdmin ? (data.order.cost ?? o.cost) : 0,
                              sentDate: data.order.sentDate ?? o.sentDate,
                              receivedDate: data.order.receivedDate,
                              deliveredDate: data.order.deliveredDate,
                          }
                        : o
                )
            );
            toast.success(`Lab case marked as ${status.toLowerCase().replace("_", " ")}`);
            return true;
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update lab status");
            return false;
        }
    };

    const handleOpenDispatch = (order: LabOrderRow) => {
        setDispatchTarget(order);
        setDispatchLabName(order.labName === UNASSIGNED_LAB ? "" : order.labName);
        setDispatchCost(String(order.cost || 0));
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
        const ok = await updateStatus(dispatchTarget.id, "SENT", {
            labName: cleanLab,
            ...(isAdmin ? { cost: Number(dispatchCost) || 0 } : {}),
        });
        setDispatchSaving(false);
        if (ok) setDispatchTarget(null);
    };

    const handleOpenCostEdit = (order: LabOrderRow) => {
        setCostTarget(order);
        setEditLabName(order.labName === UNASSIGNED_LAB ? "" : order.labName);
        setEditCost(String(order.cost || 0));
    };

    const handleSaveCostEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!costTarget) return;
        setCostSaving(true);
        try {
            const res = await fetch(`/api/lab-orders/${costTarget.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(editLabName.trim().length >= 2 ? { labName: editLabName.trim() } : {}),
                    cost: Number(editCost) || 0,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setOrders((prev) =>
                prev.map((o) =>
                    o.id === costTarget.id
                        ? { ...o, labName: data.order.labName ?? o.labName, cost: data.order.cost ?? o.cost }
                        : o
                )
            );
            toast.success("Lab order updated");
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

    const colSpan = isAdmin ? 6 : canManageStatus ? 5 : 4;

    return (
        <div className="space-y-6">
            <PageHeader
                title={isDoctor ? "My lab requests" : "Dental lab order tracking"}
                subtitle={
                    isDoctor
                        ? "Request crowns, bridges, and prosthetics for your patients and track delivery status."
                        : "Track crowns, bridges, aligners, and prosthetics from doctor request to patient delivery."
                }
                actions={
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        disabled={patients.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                        <AddOutlined sx={{ fontSize: 16 }} />
                        <span>{isDoctor ? "Request lab work" : "New lab order"}</span>
                    </button>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Pending dispatch" value={requestedCount} icon={<PendingActionsOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard label="At lab (sent)" value={inLab} icon={<BiotechOutlined sx={{ fontSize: 18 }} />} iconTone="sky" />
                <StatCard label="Ready at clinic" value={received} icon={<LocalShippingOutlined sx={{ fontSize: 18 }} />} iconTone="teal" />
                <StatCard label="Delivered" value={delivered} icon={<CheckCircleOutlineOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
            </div>

            <FilterBar
                options={[
                    { value: "ALL", label: "All orders", count: orders.length },
                    { value: "REQUESTED", label: "Requested", count: requestedCount },
                    { value: "SENT", label: "Sent", count: orders.filter((o) => o.status === "SENT").length },
                    { value: "IN_PROGRESS", label: "In progress", count: orders.filter((o) => o.status === "IN_PROGRESS").length },
                    { value: "RECEIVED", label: "Received", count: received },
                    { value: "DELIVERED", label: "Delivered", count: delivered },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                rightSlot={
                    <SearchInput
                        value={query}
                        onChange={setQuery}
                        placeholder="Search patient, doctor, lab, work..."
                        className="w-full sm:w-64"
                    />
                }
            />

            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                            <th className="px-4 py-3">Patient</th>
                            <th className="px-4 py-3">Work &amp; Lab</th>
                            <th className="px-4 py-3">Expected</th>
                            {isAdmin && <th className="px-4 py-3 text-right">Lab cost</th>}
                            <th className="px-4 py-3">Status</th>
                            {canManageStatus && <th className="px-4 py-3 text-right">Actions</th>}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {filtered.length === 0 ? (
                            <tr>
                                <td colSpan={colSpan} className="py-10 text-center text-slate-500">
                                    No lab orders match this filter.
                                </td>
                            </tr>
                        ) : (
                            filtered.map((o) => (
                                <tr key={o.id} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-900">{o.patientName}</p>
                                        {o.doctorName && (
                                            <p className="text-[11px] text-teal-700 font-medium">
                                                Req: {o.doctorName}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-800">
                                            {o.workType}
                                            {o.toothNumbers ? ` · ${o.toothNumbers}` : ""}
                                            {o.shade ? ` (${o.shade})` : ""}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {o.labName}
                                            {o.notes ? ` — ${o.notes}` : ""}
                                        </p>
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">
                                        {o.expectedDate ? formatKarachiDate(o.expectedDate, "short") : "—"}
                                    </td>
                                    {isAdmin && (
                                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenCostEdit(o)}
                                                className="inline-flex items-center gap-1 text-slate-800 hover:text-teal-700 cursor-pointer"
                                                title="Edit lab cost or vendor"
                                            >
                                                <span>{o.cost > 0 ? formatPKR(o.cost) : "Set cost"}</span>
                                                <EditOutlined sx={{ fontSize: 13 }} className="text-slate-400" />
                                            </button>
                                        </td>
                                    )}
                                    <td className="px-4 py-3">
                                        <StatusBadge status={o.status} />
                                    </td>
                                    {canManageStatus && (
                                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                                            {o.status === "REQUESTED" && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenDispatch(o)}
                                                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                                                >
                                                    Dispatch to lab
                                                </button>
                                            )}
                                            {(o.status === "SENT" || o.status === "IN_PROGRESS") && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateStatus(o.id, "RECEIVED")}
                                                    className="px-2.5 py-1 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 font-semibold cursor-pointer"
                                                >
                                                    Mark received
                                                </button>
                                            )}
                                            {o.status === "RECEIVED" && (
                                                <button
                                                    type="button"
                                                    onClick={() => updateStatus(o.id, "DELIVERED")}
                                                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                                                >
                                                    Mark delivered
                                                </button>
                                            )}
                                        </td>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <LabOrderDialog
                open={open}
                onOpenChange={setOpen}
                role={role}
                patients={patients}
                doctors={doctors}
                onCreated={(row) => setOrders((p) => [row, ...p])}
            />

            {/* Dispatch Requested Lab Order Modal (Reception / Admin) */}
            <Dialog open={Boolean(dispatchTarget)} onOpenChange={(v) => !v && setDispatchTarget(null)}>
                <DialogContent className="sm:max-w-md bg-white">
                    <DialogHeader>
                        <DialogTitle>Dispatch lab order to vendor</DialogTitle>
                    </DialogHeader>
                    {dispatchTarget && (
                        <form onSubmit={handleConfirmDispatch} className="space-y-3 text-xs">
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-0.5">
                                <p className="font-bold text-slate-900">{dispatchTarget.patientName}</p>
                                <p className="text-slate-600">
                                    {dispatchTarget.workType}
                                    {dispatchTarget.toothNumbers ? ` · ${dispatchTarget.toothNumbers}` : ""}
                                    {dispatchTarget.shade ? ` (${dispatchTarget.shade})` : ""}
                                </p>
                                {dispatchTarget.notes && (
                                    <p className="text-slate-500">Notes: {dispatchTarget.notes}</p>
                                )}
                            </div>
                            <div>
                                <Label>Dental lab name</Label>
                                <Input
                                    required
                                    value={dispatchLabName}
                                    onChange={(e) => setDispatchLabName(e.target.value)}
                                    placeholder="e.g. Precision Ceramics Lab"
                                    className="mt-1"
                                />
                            </div>
                            {isAdmin && (
                                <div>
                                    <Label>Lab cost (PKR)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        value={dispatchCost}
                                        onChange={(e) => setDispatchCost(e.target.value)}
                                        className="mt-1"
                                    />
                                </div>
                            )}
                            <DialogFooter>
                                <button
                                    type="button"
                                    onClick={() => setDispatchTarget(null)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={dispatchSaving}
                                    className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                >
                                    {dispatchSaving ? "Updating..." : "Mark as Sent"}
                                </button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Admin Cost / Vendor Editor */}
            {isAdmin && (
                <Dialog open={Boolean(costTarget)} onOpenChange={(v) => !v && setCostTarget(null)}>
                    <DialogContent className="sm:max-w-sm bg-white">
                        <DialogHeader>
                            <DialogTitle>Update lab cost &amp; vendor</DialogTitle>
                        </DialogHeader>
                        {costTarget && (
                            <form onSubmit={handleSaveCostEdit} className="space-y-3 text-xs">
                                <div>
                                    <Label>Dental lab name</Label>
                                    <Input
                                        required
                                        value={editLabName}
                                        onChange={(e) => setEditLabName(e.target.value)}
                                        className="mt-1"
                                    />
                                </div>
                                <div>
                                    <Label>Lab cost (PKR)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        value={editCost}
                                        onChange={(e) => setEditCost(e.target.value)}
                                        className="mt-1"
                                    />
                                </div>
                                <DialogFooter>
                                    <button
                                        type="button"
                                        onClick={() => setCostTarget(null)}
                                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={costSaving}
                                        className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        {costSaving ? "Saving..." : "Save"}
                                    </button>
                                </DialogFooter>
                            </form>
                        )}
                    </DialogContent>
                </Dialog>
            )}
        </div>
    );
}
