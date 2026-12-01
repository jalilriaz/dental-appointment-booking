"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import LocalShippingOutlined from "@mui/icons-material/LocalShippingOutlined";
import CheckCircleOutlineOutlined from "@mui/icons-material/CheckCircleOutlineOutlined";
import { FilterBar, PageHeader, SearchInput, StatCard } from "@/components/admin/shared";
import LabOrderDialog from "./LabOrderDialog";
import LabOrdersTable, { isLabOrderOverdue } from "./LabOrdersTable";
import type { LabOrderRow } from "./types";

export default function LabOrdersPanel({
    initialOrders,
    patients,
    isAdmin,
}: {
    initialOrders: LabOrderRow[];
    patients: Array<{ id: string; name: string; phone: string | null }>;
    isAdmin: boolean;
}) {
    const [orders, setOrders] = useState<LabOrderRow[]>(initialOrders);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return orders.filter((o) => {
            if (statusFilter === "OVERDUE" && !isLabOrderOverdue(o)) return false;
            else if (statusFilter !== "ALL" && statusFilter !== "OVERDUE" && o.status !== statusFilter) return false;
            if (!q) return true;
            return (
                o.patientName.toLowerCase().includes(q) ||
                o.labName.toLowerCase().includes(q) ||
                o.workType.toLowerCase().includes(q) ||
                (o.doctorName || "").toLowerCase().includes(q)
            );
        });
    }, [orders, statusFilter, query]);

    const updateStatus = async (id: string, status: string) => {
        try {
            const res = await fetch(`/api/lab-orders/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Update failed");
            setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: data.order.status, receivedDate: data.order.receivedDate, deliveredDate: data.order.deliveredDate } : o)));
            toast.success(`Lab case marked as ${status.toLowerCase().replace("_", " ")}`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update lab status");
        }
    };

    const inLab = orders.filter((o) => o.status === "SENT" || o.status === "IN_PROGRESS").length;
    const overdueCount = orders.filter(isLabOrderOverdue).length;
    const received = orders.filter((o) => o.status === "RECEIVED").length;
    const delivered = orders.filter((o) => o.status === "DELIVERED").length;

    return (
        <div className="space-y-6">
            <PageHeader
                title="Dental lab order tracking"
                subtitle="Track crowns, dentures, aligners, and lab cases from dispatch to delivery."
                actions={patients.length > 0 ? (
                    <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer">
                        <AddOutlined sx={{ fontSize: 16 }} /> New lab order
                    </button>
                ) : undefined}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard label="At lab (active)" value={inLab} icon={<BiotechOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard label="Ready at clinic" value={received} icon={<LocalShippingOutlined sx={{ fontSize: 18 }} />} iconTone="teal" />
                <StatCard label="Delivered to patient" value={delivered} icon={<CheckCircleOutlineOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
            </div>

            <FilterBar
                options={[
                    { value: "ALL", label: "All orders", count: orders.length },
                    { value: "OVERDUE", label: "Overdue", count: overdueCount },
                    { value: "SENT", label: "Sent", count: orders.filter((o) => o.status === "SENT").length },
                    { value: "IN_PROGRESS", label: "In progress", count: orders.filter((o) => o.status === "IN_PROGRESS").length },
                    { value: "RECEIVED", label: "Received", count: received },
                    { value: "DELIVERED", label: "Delivered", count: delivered },
                    { value: "CANCELLED", label: "Cancelled", count: orders.filter((o) => o.status === "CANCELLED").length },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                rightSlot={<SearchInput value={query} onChange={setQuery} placeholder="Search patient, doctor, lab..." className="w-60" />}
            />

            <LabOrdersTable orders={filtered} isAdmin={isAdmin} onUpdateStatus={updateStatus} />
            <LabOrderDialog open={open} onOpenChange={setOpen} patients={patients} isAdmin={isAdmin} onCreated={(row) => setOrders((p) => [row, ...p])} />
        </div>
    );
}
