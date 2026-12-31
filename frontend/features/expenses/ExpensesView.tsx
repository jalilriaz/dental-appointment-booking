"use client";

import { useState } from "react";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import CategoryOutlined from "@mui/icons-material/CategoryOutlined";
import { ConfirmDialog, FilterBar, PageHeader, SearchInput, StatCard } from "@/components/admin/shared";
import { DatePicker } from "@/components/ui/date-picker";
import { EXPENSE_CATEGORIES } from "@/lib/constants/payment-methods";
import { formatPKR, getKarachiDateKey } from "@/lib/format";
import { shiftDateKey } from "@/lib/karachi-date";
import ServerPaginationBar from "@/features/reports/ServerPaginationBar";
import ExpenseFormDialog from "./ExpenseFormDialog";
import ExpensesTable from "./ExpensesTable";
import type { ExpenseRow } from "./types";
import type { PaginatedResult } from "@/lib/data/pagination";

export interface PaginatedExpensesPayload extends PaginatedResult<ExpenseRow> {
    totalAmount: number;
    cashTotal: number;
}

type DatePreset = "all" | "today" | "7d" | "30d" | "thisMonth";

function getPresetBounds(preset: DatePreset): { start: string; end: string } {
    if (preset === "all") return { start: "", end: "" };
    const todayKey = getKarachiDateKey(new Date());
    if (preset === "today") return { start: todayKey, end: todayKey };
    if (preset === "7d") return { start: shiftDateKey(todayKey, -7), end: todayKey };
    if (preset === "30d") return { start: shiftDateKey(todayKey, -30), end: todayKey };
    const [y, m] = todayKey.split("-").map(Number);
    return { start: `${y}-${String(m).padStart(2, "0")}-01`, end: todayKey };
}

export default function ExpensesView({ initialData }: { initialData: PaginatedExpensesPayload }) {
    const [data, setData] = useState<PaginatedExpensesPayload>(initialData);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("ALL");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [preset, setPreset] = useState<DatePreset | null>("all");
    const [loading, setLoading] = useState(false);

    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<ExpenseRow | null>(null);
    const [deleting, setDeleting] = useState<ExpenseRow | null>(null);
    const [busyDelete, setBusyDelete] = useState(false);

    const fetchExpenses = async (opts?: {
        page?: number;
        pageSize?: number;
        search?: string;
        category?: string;
        start?: string;
        end?: string;
    }) => {
        const nextPage = opts?.page ?? 1;
        const nextPageSize = opts?.pageSize ?? data.pageSize;
        const nextSearch = opts?.search ?? search;
        const nextCategory = opts?.category ?? category;
        const nextStart = opts?.start ?? startDate;
        const nextEnd = opts?.end ?? endDate;

        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(nextPage),
                pageSize: String(nextPageSize),
            });
            if (nextSearch.trim()) params.set("search", nextSearch.trim());
            if (nextCategory !== "ALL") params.set("category", nextCategory);
            if (nextStart) params.set("start", nextStart);
            if (nextEnd) params.set("end", nextEnd);

            const res = await fetch(`/api/expenses?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load expenses");
            setData(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load expenses");
        } finally {
            setLoading(false);
        }
    };

    const applyPreset = (nextPreset: DatePreset) => {
        const bounds = getPresetBounds(nextPreset);
        setPreset(nextPreset);
        setStartDate(bounds.start);
        setEndDate(bounds.end);
        void fetchExpenses({ page: 1, start: bounds.start, end: bounds.end });
    };

    const confirmDelete = async () => {
        if (!deleting) return;
        setBusyDelete(true);
        try {
            const res = await fetch(`/api/expenses/${deleting.id}`, { method: "DELETE" });
            const resData = await res.json();
            if (!res.ok) throw new Error(resData.error || "Delete failed");
            toast.success("Expense deleted");
            await fetchExpenses({ page: data.page });
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to delete expense");
        } finally {
            setBusyDelete(false);
            setDeleting(null);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Clinic expenses"
                subtitle="Track operational bills, lab fees, supplies, and cash outlays"
                actions={
                    <button
                        type="button"
                        onClick={() => {
                            setEditing(null);
                            setDialogOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer"
                    >
                        <AddOutlined sx={{ fontSize: 16 }} />
                        <span>Add expense</span>
                    </button>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                    label="Filtered expenses"
                    value={formatPKR(data.totalAmount)}
                    subtext="Across all matching records"
                    icon={<ReceiptLongOutlined sx={{ fontSize: 18 }} />}
                />
                <StatCard
                    label="Cash expenses"
                    value={formatPKR(data.cashTotal)}
                    subtext="Deducted from drawer cash"
                    icon={<PaymentsOutlined sx={{ fontSize: 18 }} />}
                />
                <StatCard
                    label="Total entries"
                    value={data.total}
                    subtext="Approved closing days are locked"
                    icon={<CategoryOutlined sx={{ fontSize: 18 }} />}
                />
            </div>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <SearchInput
                            value={search}
                            onChange={setSearch}
                            placeholder="Search title, vendor, note..."
                            className="sm:w-64"
                        />
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => fetchExpenses({ page: 1 })}
                            className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {loading ? "Loading..." : "Search"}
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <DatePicker
                            value={startDate}
                            onChange={(v) => {
                                setStartDate(v || "");
                                setPreset(null);
                            }}
                            compact
                            placeholder="From date"
                            headerLabel="From date"
                        />
                        <span className="text-[#737373]">to</span>
                        <DatePicker
                            value={endDate}
                            onChange={(v) => {
                                setEndDate(v || "");
                                setPreset(null);
                            }}
                            compact
                            align="end"
                            placeholder="To date"
                            headerLabel="To date"
                        />
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => fetchExpenses({ page: 1 })}
                            className="h-9 px-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                        >
                            Apply
                        </button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1 border-t border-[#F0ECE3]">
                    <span className="text-[#666666] font-semibold mr-1">Range:</span>
                    {(
                        [
                            { key: "all", label: "All time" },
                            { key: "today", label: "Today" },
                            { key: "7d", label: "Last 7 days" },
                            { key: "30d", label: "Last 30 days" },
                            { key: "thisMonth", label: "This month" },
                        ] as const
                    ).map((p) => (
                        <button
                            key={p.key}
                            type="button"
                            disabled={loading}
                            onClick={() => applyPreset(p.key)}
                            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                                preset === p.key
                                    ? "bg-[#0A0A0A] text-[#FFD700]"
                                    : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]"
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                <FilterBar
                    value={category}
                    onChange={(nextCat) => {
                        setCategory(nextCat);
                        void fetchExpenses({ page: 1, category: nextCat });
                    }}
                    options={[{ value: "ALL", label: "All categories" }, ...EXPENSE_CATEGORIES]}
                />
            </div>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                <ExpensesTable
                    rows={data.items}
                    onEdit={(row) => {
                        setEditing(row);
                        setDialogOpen(true);
                    }}
                    onDelete={setDeleting}
                />
                <ServerPaginationBar
                    page={data.page}
                    pageSize={data.pageSize}
                    total={data.total}
                    totalPages={data.totalPages}
                    loading={loading}
                    onPageChange={(p) => fetchExpenses({ page: p })}
                    onPageSizeChange={(sz) => fetchExpenses({ page: 1, pageSize: sz })}
                />
            </div>

            <ExpenseFormDialog
                open={dialogOpen}
                editing={editing}
                onOpenChange={setDialogOpen}
                onSaved={() => void fetchExpenses({ page: editing ? data.page : 1 })}
            />

            <ConfirmDialog
                open={Boolean(deleting)}
                onOpenChange={(open) => !open && setDeleting(null)}
                title="Delete expense?"
                description={`Delete "${deleting?.title || ""}" (${deleting ? formatPKR(deleting.amount) : ""})? This action is written to the audit log.`}
                confirmLabel="Delete expense"
                variant="danger"
                loading={busyDelete}
                onConfirm={confirmDelete}
            />
        </div>
    );
}
