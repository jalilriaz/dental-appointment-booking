"use client";

import { useState } from "react";
import { PageHeader } from "@/components/admin/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AuditLogRow {
    id: string;
    userId: string | null;
    role: string | null;
    action: string;
    entity: string;
    entityId: string | null;
    oldValue: unknown;
    newValue: unknown;
    details: unknown;
    ip: string | null;
    ipAddress: string | null;
    createdAt: string;
    user: { id: string; name: string; email: string | null; role: string } | null;
}

interface FilterUser {
    id: string;
    name: string;
    email: string | null;
    role: string;
}

export default function AuditLogsPanel({
    initialLogs,
    initialTotal,
    users,
    actions,
}: {
    initialLogs: AuditLogRow[];
    initialTotal: number;
    users: FilterUser[];
    actions: string[];
}) {
    const [logs, setLogs] = useState<AuditLogRow[]>(initialLogs);
    const [total, setTotal] = useState(initialTotal);
    const [page, setPage] = useState(1);
    const limit = 25;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const [userId, setUserId] = useState("");
    const [action, setAction] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [loading, setLoading] = useState(false);

    async function fetchPage(targetPage: number) {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            params.set("page", String(targetPage));
            params.set("limit", String(limit));
            if (userId) params.set("userId", userId);
            if (action) params.set("action", action);
            if (dateFrom) params.set("dateFrom", dateFrom);
            if (dateTo) params.set("dateTo", dateTo);
            const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
            if (res.ok) {
                const data = await res.json();
                setLogs(data.logs || []);
                setTotal(data.total ?? 0);
                setPage(data.page ?? targetPage);
            }
        } finally {
            setLoading(false);
        }
    }

    async function applyFilters(e: React.FormEvent) {
        e.preventDefault();
        await fetchPage(1);
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Audit Logs"
                subtitle="Read-only security and clinical activity trail across all clinic users."
            />

            <form
                onSubmit={applyFilters}
                className="bg-white rounded-2xl border border-[#E7E2D8] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
            >
                <div>
                    <label className="font-bold text-[#404040] block mb-1">User</label>
                    <Select value={userId || "__all__"} onValueChange={(v) => setUserId(v === "__all__" ? "" : v)}>
                        <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                            <SelectValue placeholder="All Users" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="__all__" className="text-xs">All Users</SelectItem>
                            {users.map((u) => (
                                <SelectItem key={u.id} value={u.id} className="text-xs">
                                    {u.name} ({u.role})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div>
                    <label className="font-bold text-[#404040] block mb-1">Action</label>
                    <Select value={action || "__all__"} onValueChange={(v) => setAction(v === "__all__" ? "" : v)}>
                        <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                            <SelectValue placeholder="All Actions" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="__all__" className="text-xs">All Actions</SelectItem>
                            {actions.map((act) => (
                                <SelectItem key={act} value={act} className="text-xs">
                                    {act}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div>
                    <label className="font-bold text-[#404040] block mb-1">From Date</label>
                    <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                </div>
                <div>
                    <label className="font-bold text-[#404040] block mb-1">To Date</label>
                    <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                </div>
                <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold cursor-pointer disabled:opacity-50"
                >
                    {loading ? "Filtering..." : "Filter Logs"}
                </button>
            </form>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#666666] uppercase text-[10px]">
                        <tr>
                            <th className="px-4 py-3">Timestamp</th>
                            <th className="px-4 py-3">Actor</th>
                            <th className="px-4 py-3">Action</th>
                            <th className="px-4 py-3">Entity</th>
                            <th className="px-4 py-3">Old / New Values</th>
                            <th className="px-4 py-3">IP</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {logs.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-4 py-8 text-center text-[#737373]">
                                    No audit entries match your filters.
                                </td>
                            </tr>
                        ) : (
                            logs.map((log) => (
                                <tr key={log.id} className="hover:bg-[#FAFAF9]/70 align-top">
                                    <td className="px-4 py-3 whitespace-nowrap text-[#525252]">
                                        {new Date(log.createdAt).toLocaleString("en-GB", { timeZone: "Asia/Karachi" })}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-[#111111]">{log.user?.name || "System"}</div>
                                        <div className="text-[10px] text-[#666666]">{log.role || log.user?.role || "—"}</div>
                                    </td>
                                    <td className="px-4 py-3 font-mono font-bold text-[#8A5E00]">{log.action}</td>
                                    <td className="px-4 py-3">
                                        <span className="font-semibold text-[#262626]">{log.entity}</span>
                                        {log.entityId && <span className="block text-[10px] font-mono text-[#737373]">{log.entityId.slice(0, 8)}</span>}
                                    </td>
                                    <td className="px-4 py-3 max-w-xs space-y-1 font-mono text-[10px]">
                                        {log.oldValue !== null && log.oldValue !== undefined && (
                                            <div className="text-rose-700 bg-rose-50 px-2 py-1 rounded">
                                                Old: {JSON.stringify(log.oldValue)}
                                            </div>
                                        )}
                                        {log.newValue !== null && log.newValue !== undefined && (
                                            <div className="text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                                                New: {JSON.stringify(log.newValue)}
                                            </div>
                                        )}
                                        {log.details !== null && log.details !== undefined && (
                                            <div className="text-[#525252] bg-[#FAFAF9] px-2 py-1 rounded">
                                                {JSON.stringify(log.details)}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-mono text-[#666666]">{log.ip || log.ipAddress || "—"}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <div className="flex items-center justify-between bg-white rounded-2xl border border-[#E7E2D8] px-4 py-3 text-xs">
                <span className="text-[#525252] font-medium">
                    Showing page <span className="font-bold text-[#111111]">{page}</span> of{" "}
                    <span className="font-bold text-[#111111]">{totalPages}</span> ({total} total entries)
                </span>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        disabled={loading || page <= 1}
                        onClick={() => fetchPage(page - 1)}
                        className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] font-semibold text-[#404040] hover:bg-[#FAFAF9] cursor-pointer disabled:opacity-40"
                    >
                        Previous
                    </button>
                    <button
                        type="button"
                        disabled={loading || page >= totalPages}
                        onClick={() => fetchPage(page + 1)}
                        className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] font-semibold text-[#404040] hover:bg-[#FAFAF9] cursor-pointer disabled:opacity-40"
                    >
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}
