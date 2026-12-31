"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import AccountBalanceWalletOutlined from "@mui/icons-material/AccountBalanceWalletOutlined";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import { PageHeader, StatCard } from "@/components/admin/shared";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import ServerPaginationBar from "@/features/reports/ServerPaginationBar";
import type { AgingReportData, AgingRowItem, PaginatedResult } from "@/features/reports/types";

export default function ReceivablesQueue({ initialData }: { initialData: AgingReportData }) {
    const { summary } = initialData;
    const [rowsPage, setRowsPage] = useState<PaginatedResult<AgingRowItem>>(initialData.rowsPage);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(false);

    const fetchPage = async (page: number, pageSize = rowsPage.pageSize, q = search) => {
        setLoading(true);
        try {
            const params = new URLSearchParams({
                page: String(page),
                pageSize: String(pageSize),
            });
            if (q.trim()) params.set("search", q.trim());
            const res = await fetch(`/api/staff/receivables?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load open balances");
            setRowsPage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load open balances");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Open patient balances"
                subtitle="Patients with pending care-plan installments or unpaid completed visits. Click a patient to collect balance."
            />

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <StatCard
                    label="Total receivable"
                    value={formatPKR(summary.total)}
                    subtext={`${initialData.rows.length} open account(s)`}
                    icon={<AccountBalanceWalletOutlined sx={{ fontSize: 18 }} />}
                />
                <StatCard label="0–30 days" value={formatPKR(summary.bucket0_30)} subtext="Current balance" icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />} />
                <StatCard label="31–60 days" value={formatPKR(summary.bucket31_60)} subtext="Follow-up due" icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />} iconTone="sky" />
                <StatCard label="61–90 days" value={formatPKR(summary.bucket61_90)} subtext="Overdue" icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard label="90+ days" value={formatPKR(summary.bucket90Plus)} subtext="High priority" icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
            </div>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#F0ECE3] flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#111111]">Receivables queue ({rowsPage.total})</h3>
                    <div className="flex items-center gap-2 text-xs">
                        <div className="relative">
                            <SearchOutlined sx={{ fontSize: 15 }} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#737373]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") void fetchPage(1, rowsPage.pageSize, search);
                                }}
                                placeholder="Search patient, phone, service..."
                                className="h-8 w-56 rounded-xl border border-[#E7E2D8] pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#CA8A04]/20/30"
                            />
                        </div>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => fetchPage(1, rowsPage.pageSize, search)}
                            className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                            Search
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#666666] font-semibold">
                            <tr>
                                <th className="px-4 py-3">Patient</th>
                                <th className="px-4 py-3">Type</th>
                                <th className="px-4 py-3">Service</th>
                                <th className="px-4 py-3">Started</th>
                                <th className="px-4 py-3 text-right">Age</th>
                                <th className="px-4 py-3 text-right">Billed</th>
                                <th className="px-4 py-3 text-right">Net Paid</th>
                                <th className="px-4 py-3 text-right">Balance</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0ECE3]">
                            {rowsPage.items.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="py-10 text-center text-[#666666]">
                                        No open patient balances match this filter.
                                    </td>
                                </tr>
                            ) : (
                                rowsPage.items.map((r) => (
                                    <tr key={`${r.kind}-${r.id}`} className="hover:bg-[#FAFAF9]">
                                        <td className="px-4 py-3">
                                            <Link href={`/staff/patients/${r.patientId}`} className="font-semibold text-[#8A5E00] hover:underline">
                                                {r.patientName}
                                            </Link>
                                            {r.patientPhone && <p className="text-[11px] text-[#666666]">{r.patientPhone}</p>}
                                        </td>
                                        <td className="px-4 py-3 text-[#525252]">{r.kind}</td>
                                        <td className="px-4 py-3 font-medium text-[#262626]">{r.treatmentName}</td>
                                        <td className="px-4 py-3 text-[#525252] whitespace-nowrap">{formatKarachiDate(r.referenceDate, "medium")}</td>
                                        <td className="px-4 py-3 text-right font-semibold">{r.ageDays}d</td>
                                        <td className="px-4 py-3 text-right">{formatPKR(r.totalCost)}</td>
                                        <td className="px-4 py-3 text-right text-emerald-700">{formatPKR(r.paid)}</td>
                                        <td className="px-4 py-3 text-right font-bold text-rose-700">{formatPKR(r.balance)}</td>
                                        <td className="px-4 py-3 text-right">
                                            <Link
                                                href={r.kind === "Visit"
                                                    ? `/staff/appointments?q=${r.id}`
                                                    : `/staff/patients/${r.patientId}`}
                                                className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] hover:bg-[#FEF3C7] font-semibold"
                                            >
                                                Collect
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <ServerPaginationBar
                    page={rowsPage.page}
                    pageSize={rowsPage.pageSize}
                    total={rowsPage.total}
                    totalPages={rowsPage.totalPages}
                    loading={loading}
                    onPageChange={(p) => fetchPage(p)}
                    onPageSizeChange={(sz) => fetchPage(1, sz)}
                />
            </div>
        </div>
    );
}
