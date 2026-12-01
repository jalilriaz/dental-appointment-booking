"use client";

import { StatusBadge } from "@/components/admin/shared";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import type { LabOrderRow } from "./types";

export function isLabOrderOverdue(o: LabOrderRow): boolean {
    if (!o.expectedDate) return false;
    if (o.status === "RECEIVED" || o.status === "DELIVERED" || o.status === "CANCELLED") return false;
    const expDay = o.expectedDate.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    return expDay < today;
}

export default function LabOrdersTable({
    orders,
    isAdmin,
    onUpdateStatus,
}: {
    orders: LabOrderRow[];
    isAdmin: boolean;
    onUpdateStatus: (id: string, status: string) => void;
}) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                        <th className="px-4 py-3">Patient &amp; Doctor</th>
                        <th className="px-4 py-3">Case &amp; Lab</th>
                        <th className="px-4 py-3">Sent / Expected</th>
                        {isAdmin && <th className="px-4 py-3 text-right">Lab fee</th>}
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Update status</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {orders.length === 0 ? (
                        <tr><td colSpan={isAdmin ? 6 : 5} className="py-10 text-center text-slate-500">No lab orders match this filter.</td></tr>
                    ) : orders.map((o) => {
                        const overdue = isLabOrderOverdue(o);
                        return (
                            <tr key={o.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-900">{o.patientName}</p>
                                    <p className="text-[11px] text-slate-500">{o.doctorName || "—"}</p>
                                </td>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-slate-800">{o.workType}{o.toothNumbers ? ` · ${o.toothNumbers}` : ""}</p>
                                    <p className="text-[11px] text-slate-500">{o.labName}</p>
                                </td>
                                <td className="px-4 py-3 text-slate-600">
                                    <div>{formatKarachiDate(o.sentDate, "short")}</div>
                                    <div className="text-[11px] text-slate-500">Due: {o.expectedDate ? formatKarachiDate(o.expectedDate, "short") : "—"}</div>
                                </td>
                                {isAdmin && <td className="px-4 py-3 text-right font-semibold">{o.cost !== null ? formatPKR(o.cost) : "—"}</td>}
                                <td className="px-4 py-3">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <StatusBadge status={o.status} />
                                        {overdue && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">Overdue</span>}
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                                    {o.status === "SENT" && (
                                        <button type="button" onClick={() => onUpdateStatus(o.id, "IN_PROGRESS")} className="px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer">In progress</button>
                                    )}
                                    {(o.status === "SENT" || o.status === "IN_PROGRESS") && (
                                        <button type="button" onClick={() => onUpdateStatus(o.id, "RECEIVED")} className="px-2 py-1 rounded-lg border border-teal-200 text-teal-700 hover:bg-teal-50 font-semibold cursor-pointer">Mark received</button>
                                    )}
                                    {o.status === "RECEIVED" && (
                                        <button type="button" onClick={() => onUpdateStatus(o.id, "DELIVERED")} className="px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer">Mark delivered</button>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
