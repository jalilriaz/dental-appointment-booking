"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import MarkEmailReadOutlined from "@mui/icons-material/MarkEmailReadOutlined";
import ErrorOutlineOutlined from "@mui/icons-material/ErrorOutlineOutlined";
import SkipNextOutlined from "@mui/icons-material/SkipNextOutlined";
import ReplayOutlined from "@mui/icons-material/ReplayOutlined";
import { FilterBar, PageHeader, Pagination, SearchInput, StatCard, StatusBadge } from "@/components/admin/shared";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatKarachiDate, formatKarachiTime } from "@/lib/format";
import type { NotificationLogRow } from "./types";
import { generateWhatsAppDeepLink } from "@/lib/precautions";

interface NotificationCounts {
    all: number;
    sent: number;
    failed: number;
    skipped: number;
}

export default function NotificationLogPanel({
    initialLogs,
    initialTotal,
    initialCounts,
    pageSize = 15,
}: {
    initialLogs: NotificationLogRow[];
    initialTotal: number;
    initialCounts: NotificationCounts;
    pageSize?: number;
}) {
    const [logs, setLogs] = useState<NotificationLogRow[]>(initialLogs);
    const [total, setTotal] = useState(initialTotal);
    const [counts, setCounts] = useState<NotificationCounts>(initialCounts);
    const [page, setPage] = useState(1);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [channelFilter, setChannelFilter] = useState("ALL");
    const [query, setQuery] = useState("");
    const [loading, setLoading] = useState(false);
    const [retryingId, setRetryingId] = useState<string | null>(null);
    const isFirstRender = useRef(true);

    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const fetchPage = useCallback(
        async (targetPage: number, status: string, channel: string, q: string) => {
            setLoading(true);
            try {
                const params = new URLSearchParams({
                    page: String(targetPage),
                    limit: String(pageSize),
                    status,
                    channel,
                    q,
                });
                const res = await fetch(`/api/notifications/logs?${params.toString()}`);
                if (!res.ok) throw new Error("Failed to load notification logs");
                const data = await res.json();
                setLogs(data.logs || []);
                setTotal(data.total ?? 0);
                setPage(data.page ?? targetPage);
                if (data.counts) setCounts(data.counts);
            } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to load logs");
            } finally {
                setLoading(false);
            }
        },
        [pageSize]
    );

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        const timer = setTimeout(() => {
            fetchPage(1, statusFilter, channelFilter, query);
        }, 250);
        return () => clearTimeout(timer);
    }, [statusFilter, channelFilter, query, fetchPage]);

    const handleRetry = async (logId: string) => {
        setRetryingId(logId);
        try {
            const res = await fetch(`/api/notifications/logs/${logId}/retry`, { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Retry failed");
            toast.success(`Retry recorded with status: ${data.log.status}`);
            await fetchPage(page, statusFilter, channelFilter, query);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Retry failed");
        } finally {
            setRetryingId(null);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Notification log"
                subtitle="Record of email and past WhatsApp messages. WhatsApp is not sent automatically; open a chat to message a patient."
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard label="Delivered (sent)" value={counts.sent} icon={<MarkEmailReadOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
                <StatCard label="Failed attempts" value={counts.failed} icon={<ErrorOutlineOutlined sx={{ fontSize: 18 }} />} iconTone="gold" />
                <StatCard label="Skipped (policy/quiet)" value={counts.skipped} icon={<SkipNextOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
            </div>

            <FilterBar
                options={[
                    { value: "ALL", label: "All statuses", count: counts.all },
                    { value: "SENT", label: "Sent", count: counts.sent },
                    { value: "FAILED", label: "Failed", count: counts.failed },
                    { value: "SKIPPED", label: "Skipped", count: counts.skipped },
                ]}
                value={statusFilter}
                onChange={setStatusFilter}
                rightSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <Select value={channelFilter} onValueChange={setChannelFilter}>
                            <SelectTrigger size="sm" aria-label="Filter by channel" className="w-36 h-9 bg-white text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL" className="text-xs">All channels</SelectItem>
                                <SelectItem value="WHATSAPP" className="text-xs">WhatsApp</SelectItem>
                                <SelectItem value="EMAIL" className="text-xs">Email</SelectItem>
                            </SelectContent>
                        </Select>
                        <SearchInput value={query} onChange={setQuery} placeholder="Search recipient, patient, template..." className="w-full sm:w-60" />
                    </div>
                }
            />

            <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#525252] font-semibold">
                            <tr>
                                <th className="px-4 py-3">Timestamp</th>
                                <th className="px-4 py-3">Channel</th>
                                <th className="px-4 py-3">Recipient</th>
                                <th className="px-4 py-3">Template &amp; summary</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className={`divide-y divide-[#F0ECE3] transition-opacity ${loading ? "opacity-60" : ""}`}>
                            {logs.length === 0 ? (
                                <tr><td colSpan={6} className="py-10 text-center text-[#666666]">No notification attempts match this filter.</td></tr>
                            ) : logs.map((l) => (
                                <tr key={l.id} className="hover:bg-[#FAFAF9]/70">
                                    <td className="px-4 py-3 whitespace-nowrap text-[#525252]">{formatKarachiDate(l.createdAt, "short")} · {formatKarachiTime(l.createdAt)}</td>
                                    <td className="px-4 py-3 font-semibold text-[#262626]">{l.channel}</td>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-[#111111]">{l.patientName || "Patient"}</p>
                                        <p className="text-[11px] text-[#666666]">{l.recipient}</p>
                                    </td>
                                    <td className="px-4 py-3 max-w-xs">
                                        <p className="font-medium text-[#262626]">{l.templateKey}</p>
                                        {l.errorMessage ? (
                                            <p className="text-[11px] text-rose-700 truncate" title={l.errorMessage}>{l.errorMessage}</p>
                                        ) : l.messagePreview ? (
                                            <p className="text-[11px] text-[#666666] truncate">{l.messagePreview}</p>
                                        ) : null}
                                    </td>
                                    <td className="px-4 py-3"><StatusBadge status={l.status} /></td>
                                    <td className="px-4 py-3 text-right">
                                        {l.channel === "WHATSAPP" && l.status !== "SENT" && l.recipient.replace(/\D/g, "").length >= 10 && (
                                            <a href={generateWhatsAppDeepLink(l.recipient, "")} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] font-semibold">
                                                Open chat
                                            </a>
                                        )}
                                        {l.channel === "EMAIL" && ["booking_confirmation", "appointment_reminder", "doctor_leave", "recall_6_month"].includes(l.templateKey) && (l.status === "FAILED" || l.status === "SKIPPED") && (
                                            <button type="button" disabled={retryingId === l.id} onClick={() => handleRetry(l.id)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] font-semibold cursor-pointer disabled:opacity-50">
                                                <ReplayOutlined sx={{ fontSize: 14 }} /> {retryingId === l.id ? "..." : "Retry"}
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <Pagination
                    page={page}
                    totalPages={totalPages}
                    totalItems={total}
                    pageSize={pageSize}
                    onPageChange={(nextPage) => fetchPage(nextPage, statusFilter, channelFilter, query)}
                />
            </div>
        </div>
    );
}
