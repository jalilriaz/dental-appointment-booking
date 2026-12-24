"use client";

import { useState } from "react";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import UndoOutlined from "@mui/icons-material/UndoOutlined";
import { StatCard, StatusBadge } from "@/components/admin/shared";
import { getExpenseCategoryLabel, getPaymentMethodLabel } from "@/lib/constants/payment-methods";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import RefundDialog, { type RefundTargetPayment } from "@/components/admin/patients/RefundDialog";
import type { ProfitReportData } from "./types";

interface ProfitOverviewTabProps {
    data: ProfitReportData;
    onRefunded: () => void;
}

export default function ProfitOverviewTab({ data, onRefunded }: ProfitOverviewTabProps) {
    const [refundTarget, setRefundTarget] = useState<RefundTargetPayment | null>(null);

    return (
        <div className="space-y-5">
            <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 text-xs text-teal-900">
                <strong>Cash-basis profit definition:</strong> Net Profit = (Payments received − Refunds issued) − Dental lab costs − Operating expenses for {data.startDateKey} to {data.endDateKey} (computed from payment, refund, lab order, and clinic expense ledgers).
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <StatCard label="Payments received" value={formatPKR(data.paymentsTotal)} subtext="Gross cash & digital receipts" icon={<PaymentsOutlined sx={{ fontSize: 18 }} />} />
                <StatCard label="Refunds issued" value={formatPKR(data.refundsTotal)} subtext="Returned to patients" icon={<UndoOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard
                    label="Dental lab costs"
                    value={formatPKR(data.labCostsTotal)}
                    subtext={`${data.labOrdersCount} priced lab ${data.labOrdersCount === 1 ? "order" : "orders"} deducted`}
                    icon={<BiotechOutlined sx={{ fontSize: 18 }} />}
                    iconTone="teal"
                />
                <StatCard label="Operating expenses" value={formatPKR(data.expensesTotal)} subtext="Recorded clinic expense bills" icon={<ReceiptLongOutlined sx={{ fontSize: 18 }} />} iconTone="sky" />
                <StatCard label="Cash-basis profit" value={formatPKR(data.profit)} subtext={`Net revenue: ${formatPKR(data.netRevenue)}`} trendPositive={data.profit >= 0} icon={<TrendingUpOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Collections by payment method</h3>
                    <table className="w-full text-xs text-left">
                        <thead className="text-slate-500 border-b border-slate-100">
                            <tr><th className="py-2">Method</th><th className="py-2 text-right">Collected</th><th className="py-2 text-right">Refunded</th><th className="py-2 text-right">Net</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.methodBreakdown.map((m) => (
                                <tr key={m.method}>
                                    <td className="py-2 font-medium text-slate-800">{m.label}</td>
                                    <td className="py-2 text-right">{formatPKR(m.payments)}</td>
                                    <td className="py-2 text-right text-rose-700">{formatPKR(m.refunds)}</td>
                                    <td className="py-2 text-right font-bold text-slate-900">{formatPKR(m.net)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Operating expenses by category</h3>
                    {data.expenseBreakdown.length === 0 ? (
                        <p className="text-xs text-slate-500 py-6 text-center">No operating expenses recorded in this date range.</p>
                    ) : (
                        <div className="space-y-2 text-xs">
                            {data.expenseBreakdown.map((e) => (
                                <div key={e.category} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                                    <span className="font-medium text-slate-700">{getExpenseCategoryLabel(e.category)}</span>
                                    <span className="font-bold text-slate-900">{formatPKR(e.amount)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Dedicated Dental Lab Orders Deduction Ledger */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">
                            Dental lab order deductions ({data.labOrders.length})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                            Directly deducted from clinic revenue by lab work type, tooth specs, and vendor (dated on clinic receipt, or dispatch when priced upfront)
                        </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full self-start sm:self-auto">
                        <span>Total Lab Deduction:</span>
                        <span>− {formatPKR(data.labCostsTotal)}</span>
                    </span>
                </div>

                {data.labVendorBreakdown.length > 0 && (
                    <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-[11px] font-semibold text-slate-500">By dental lab vendor:</span>
                        {data.labVendorBreakdown.map((v) => (
                            <span
                                key={v.labName}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800"
                            >
                                <span className="font-semibold">{v.labName}</span>
                                <span className="text-slate-400">·</span>
                                <span className="text-[11px] text-slate-500">
                                    {v.ordersCount} {v.ordersCount === 1 ? "order" : "orders"}
                                </span>
                                <span className="font-bold text-teal-700">{formatPKR(v.totalCost)}</span>
                            </span>
                        ))}
                    </div>
                )}

                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Patient</th>
                                <th className="px-4 py-2.5">Doctor</th>
                                <th className="px-4 py-2.5">Lab work &amp; clinical details</th>
                                <th className="px-4 py-2.5">Dental lab vendor</th>
                                <th className="px-4 py-2.5">Stage</th>
                                <th className="px-4 py-2.5 text-right">Deducted price</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.labOrders.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-500">
                                        No priced dental lab orders in this period.
                                    </td>
                                </tr>
                            ) : (
                                data.labOrders.map((o) => (
                                    <tr key={o.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                                            <div>{formatKarachiDate(o.effectiveDate, "medium")}</div>
                                            <span className="text-[10px] font-semibold text-slate-400">
                                                {o.dateBasis === "RECEIVED" ? "On receive" : "On dispatch"}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="font-semibold text-slate-900">{o.patientName}</span>
                                                {o.patientCode && (
                                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                                        #{o.patientCode}
                                                    </span>
                                                )}
                                            </div>
                                            {o.treatmentName && (
                                                <div className="text-[11px] text-emerald-700 font-medium">
                                                    {o.treatmentName}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-700">
                                            {o.doctorName || "Unassigned"}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="font-semibold text-slate-900">{o.workType}</span>
                                                {o.toothNumbers && (
                                                    <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">
                                                        Tooth {o.toothNumbers}
                                                    </span>
                                                )}
                                                {o.shade && (
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
                                                        Shade {o.shade}
                                                    </span>
                                                )}
                                            </div>
                                            {o.notes && (
                                                <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                                                    {o.notes}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 font-medium text-slate-800">{o.labName}</td>
                                        <td className="px-4 py-2.5">
                                            <StatusBadge status={o.status} />
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-bold text-rose-700 whitespace-nowrap">
                                            − {formatPKR(o.cost)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Revenue by doctor</h3>
                        <p className="text-[11px] text-slate-500">Attributed via appointment/lab order doctor, falling back to patient primary doctor</p>
                    </div>
                    <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full">
                        {data.doctorBreakdown.length} {data.doctorBreakdown.length === 1 ? "doctor" : "doctors"}
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Doctor</th>
                                <th className="px-4 py-2.5 text-right">Completed visits</th>
                                <th className="px-4 py-2.5 text-right">Collected</th>
                                <th className="px-4 py-2.5 text-right">Refunded</th>
                                <th className="px-4 py-2.5 text-right">Net revenue</th>
                                <th className="px-4 py-2.5 text-right">Lab costs</th>
                                <th className="px-4 py-2.5 text-right">Net after lab</th>
                                <th className="px-4 py-2.5 text-right">Share</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.doctorBreakdown.length === 0 ? (
                                <tr><td colSpan={8} className="py-8 text-center text-slate-500">No doctor activity in this period.</td></tr>
                            ) : (
                                data.doctorBreakdown.map((d) => {
                                    const share = data.netRevenue > 0 ? Math.max(0, Math.round((d.net / data.netRevenue) * 100)) : 0;
                                    return (
                                        <tr key={d.doctorId ?? "unassigned"} className="hover:bg-slate-50/60">
                                            <td className="px-4 py-2.5">
                                                <div className="font-semibold text-slate-900">{d.doctorName}</div>
                                                <div className="text-[11px] text-slate-500">{d.specialty}</div>
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-medium text-slate-700">{d.completedVisits}</td>
                                            <td className="px-4 py-2.5 text-right text-slate-700">{formatPKR(d.payments)}</td>
                                            <td className="px-4 py-2.5 text-right text-rose-700">{formatPKR(d.refunds)}</td>
                                            <td className="px-4 py-2.5 text-right font-bold text-slate-900">{formatPKR(d.net)}</td>
                                            <td className="px-4 py-2.5 text-right text-rose-700">
                                                {d.labCosts > 0 ? `− ${formatPKR(d.labCosts)}` : formatPKR(0)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                                                {formatPKR(d.netAfterLab)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right">
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                                    {share}%
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Recent payments &amp; refunds ({data.recentPayments.length})</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr><th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Patient</th><th className="px-4 py-2.5">Service</th><th className="px-4 py-2.5">Method</th><th className="px-4 py-2.5 text-right">Amount</th><th className="px-4 py-2.5 text-right no-print">Action</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.recentPayments.length === 0 ? (
                                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No payments or refunds in this period.</td></tr>
                            ) : data.recentPayments.map((p) => {
                                const isRef = p.type === "REFUND";
                                const refundable = Math.max(0, p.amount - p.priorRefunded);
                                return (
                                    <tr key={p.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatKarachiDate(p.date, "medium")}</td>
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{p.patientName}</td>
                                        <td className="px-4 py-2.5 text-slate-700">
                                            <div>{p.treatmentName}</div>
                                            {p.doctorName ? <span className="inline-block text-[10px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded mt-0.5">{p.doctorName}</span> : null}
                                            {p.notes ? <span className="block text-[11px] text-slate-400 truncate max-w-xs">{p.notes}</span> : null}
                                        </td>
                                        <td className="px-4 py-2.5">{getPaymentMethodLabel(p.method)}{isRef ? <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">Refund</span> : null}</td>
                                        <td className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${isRef ? "text-rose-700" : "text-slate-900"}`}>{isRef ? "− " : ""}{formatPKR(p.amount)}</td>
                                        <td className="px-4 py-2.5 text-right no-print">
                                            {!isRef && refundable > 0 && (
                                                <button type="button" onClick={() => setRefundTarget({ id: p.id, amount: refundable, method: p.method, treatmentName: p.treatmentName })} className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer">
                                                    Refund
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <RefundDialog target={refundTarget} onClose={() => setRefundTarget(null)} onSuccess={onRefunded} />
        </div>
    );
}
