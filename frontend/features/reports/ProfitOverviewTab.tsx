"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import KeyboardArrowDownOutlined from "@mui/icons-material/KeyboardArrowDownOutlined";
import KeyboardArrowRightOutlined from "@mui/icons-material/KeyboardArrowRightOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import TrendingUpOutlined from "@mui/icons-material/TrendingUpOutlined";
import UndoOutlined from "@mui/icons-material/UndoOutlined";
import { StatCard, StatusBadge } from "@/components/admin/shared";
import { ALL_PAYMENT_METHODS, getExpenseCategoryLabel, getPaymentMethodLabel } from "@/lib/constants/payment-methods";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import RefundDialog, { type RefundTargetPayment } from "@/components/admin/patients/RefundDialog";
import CashflowTrendChart from "./charts/CashflowTrendChart";
import DoctorPerformanceChart from "./charts/DoctorPerformanceChart";
import MethodDonutChart from "./charts/MethodDonutChart";
import TreatmentRevenueChart from "./charts/TreatmentRevenueChart";
import ServerPaginationBar from "./ServerPaginationBar";
import type {
    PaginatedResult,
    ProfitExpenseItem,
    ProfitLabOrderItem,
    ProfitPaymentItem,
    ProfitReportData,
} from "./types";

interface ProfitOverviewTabProps {
    data: ProfitReportData;
    startDateKey: string;
    endDateKey: string;
    doctorId: string;
    onRefunded: () => void;
}

export default function ProfitOverviewTab({
    data,
    startDateKey,
    endDateKey,
    doctorId,
    onRefunded,
}: ProfitOverviewTabProps) {
    const [refundTarget, setRefundTarget] = useState<RefundTargetPayment | null>(null);
    const [expandedDoctorKey, setExpandedDoctorKey] = useState<string | null>(null);

    // Server-side paginated state for the 3 ledgers
    const [paymentsPage, setPaymentsPage] = useState<PaginatedResult<ProfitPaymentItem>>(data.paymentsPage);
    const [paymentsLoading, setPaymentsLoading] = useState(false);
    const [paymentSearch, setPaymentSearch] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("all");

    const [labOrdersPage, setLabOrdersPage] = useState<PaginatedResult<ProfitLabOrderItem>>(data.labOrdersPage);
    const [labOrdersLoading, setLabOrdersLoading] = useState(false);

    const [expensesPage, setExpensesPage] = useState<PaginatedResult<ProfitExpenseItem>>(data.expensesPage);
    const [expensesLoading, setExpensesLoading] = useState(false);

    // Reset paginated views when top-level report data refreshes (date/doctor change)
    useEffect(() => {
        setPaymentsPage(data.paymentsPage);
        setLabOrdersPage(data.labOrdersPage);
        setExpensesPage(data.expensesPage);
        setPaymentSearch("");
        setPaymentMethod("all");
    }, [data]);

    const fetchPaymentsPage = async (page: number, pageSize = paymentsPage.pageSize, search = paymentSearch, method = paymentMethod) => {
        setPaymentsLoading(true);
        try {
            const params = new URLSearchParams({
                type: "profit",
                section: "payments",
                start: startDateKey,
                end: endDateKey,
                doctorId,
                page: String(page),
                pageSize: String(pageSize),
            });
            if (search.trim()) params.set("search", search.trim());
            if (method !== "all") params.set("method", method);
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load payments");
            setPaymentsPage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load payments");
        } finally {
            setPaymentsLoading(false);
        }
    };

    const fetchLabOrdersPage = async (page: number, pageSize = labOrdersPage.pageSize) => {
        setLabOrdersLoading(true);
        try {
            const params = new URLSearchParams({
                type: "profit",
                section: "labOrders",
                start: startDateKey,
                end: endDateKey,
                doctorId,
                page: String(page),
                pageSize: String(pageSize),
            });
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load lab orders");
            setLabOrdersPage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load lab orders");
        } finally {
            setLabOrdersLoading(false);
        }
    };

    const fetchExpensesPage = async (page: number, pageSize = expensesPage.pageSize) => {
        setExpensesLoading(true);
        try {
            const params = new URLSearchParams({
                type: "profit",
                section: "expenses",
                start: startDateKey,
                end: endDateKey,
                page: String(page),
                pageSize: String(pageSize),
            });
            const res = await fetch(`/api/reports?${params.toString()}`);
            if (!res.ok) throw new Error("Failed to load expenses");
            setExpensesPage(await res.json());
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load expenses");
        } finally {
            setExpensesLoading(false);
        }
    };

    const refundRate = data.paymentsTotal > 0 ? ((data.refundsTotal / data.paymentsTotal) * 100).toFixed(1) : "0.0";

    return (
        <div className="space-y-5">
            <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                    <strong>Cash-basis profit definition:</strong> Net Profit = (Payments received − Refunds issued) − Dental lab costs − Operating expenses for {data.startDateKey} to {data.endDateKey}.
                </span>
                <span className="font-bold text-teal-800">
                    {data.totalUniquePatients} unique {data.totalUniquePatients === 1 ? "patient" : "patients"} treated · {data.profitMarginPercent}% net margin
                </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                <StatCard
                    label="Payments received"
                    value={formatPKR(data.paymentsTotal)}
                    subtext={`${data.totalUniquePatients} unique patients`}
                    icon={<PaymentsOutlined sx={{ fontSize: 18 }} />}
                />
                <StatCard
                    label="Refunds issued"
                    value={formatPKR(data.refundsTotal)}
                    subtext={`${refundRate}% refund rate`}
                    icon={<UndoOutlined sx={{ fontSize: 18 }} />}
                    iconTone="amber"
                />
                <StatCard
                    label="Dental lab costs"
                    value={formatPKR(data.labCostsTotal)}
                    subtext={`${data.labOrdersCount} priced lab ${data.labOrdersCount === 1 ? "order" : "orders"} deducted`}
                    icon={<BiotechOutlined sx={{ fontSize: 18 }} />}
                    iconTone="teal"
                />
                <StatCard
                    label="Operating expenses"
                    value={formatPKR(data.expensesTotal)}
                    subtext={`${data.recentExpenses.length} recorded ${data.recentExpenses.length === 1 ? "bill" : "bills"}`}
                    icon={<ReceiptLongOutlined sx={{ fontSize: 18 }} />}
                    iconTone="sky"
                />
                <StatCard
                    label="Cash-basis profit"
                    value={formatPKR(data.profit)}
                    subtext={`Net rev: ${formatPKR(data.netRevenue)} (${data.profitMarginPercent}%)`}
                    trendPositive={data.profit >= 0}
                    icon={<TrendingUpOutlined sx={{ fontSize: 18 }} />}
                    iconTone="emerald"
                />
            </div>

            {/* Charts Row 1: Cashflow Trend + Payment Method Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-bold text-slate-900">Revenue vs. deductions trend</h3>
                            <p className="text-[11px] text-slate-500">Daily collections compared with lab, expense, and refund outflows</p>
                        </div>
                    </div>
                    <CashflowTrendChart data={data.dailySeries} />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Collections by payment method</h3>
                        <p className="text-[11px] text-slate-500">Gross receipts split across cash &amp; digital channels</p>
                    </div>
                    <MethodDonutChart data={data.methodBreakdown} netRevenue={data.netRevenue} />
                </div>
            </div>

            {/* Doctor Performance & Patient Volume (Chart + Expandable Table) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Doctor performance &amp; patient volume</h3>
                        <p className="text-[11px] text-slate-500">
                            Unique patients treated, new vs. returning split, and net revenue per doctor. Click any doctor row to inspect their treated patients.
                        </p>
                    </div>
                    <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full">
                        {data.doctorBreakdown.length} {data.doctorBreakdown.length === 1 ? "doctor" : "doctors"}
                    </span>
                </div>

                <div className="p-4 border-b border-slate-100">
                    <DoctorPerformanceChart data={data.doctorBreakdown} />
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Doctor</th>
                                <th className="px-4 py-2.5 text-right">Patients treated</th>
                                <th className="px-4 py-2.5 text-right">Visits (Done / Total)</th>
                                <th className="px-4 py-2.5 text-right">Collected</th>
                                <th className="px-4 py-2.5 text-right">Lab costs</th>
                                <th className="px-4 py-2.5 text-right">Net after lab</th>
                                <th className="px-4 py-2.5 text-right">Avg / patient</th>
                                <th className="px-4 py-2.5 text-right">Share</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {data.doctorBreakdown.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-8 text-center text-slate-500">
                                        No doctor activity in this period.
                                    </td>
                                </tr>
                            ) : (
                                data.doctorBreakdown.map((d) => {
                                    const rowKey = d.doctorId ?? "unassigned";
                                    const isExpanded = expandedDoctorKey === rowKey;
                                    const share = data.netRevenue > 0 ? Math.max(0, Math.round((d.net / data.netRevenue) * 100)) : 0;
                                    return (
                                        <Fragment key={rowKey}>
                                            <tr
                                                onClick={() => setExpandedDoctorKey(isExpanded ? null : rowKey)}
                                                className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="flex items-center gap-2">
                                                        {isExpanded ? (
                                                            <KeyboardArrowDownOutlined sx={{ fontSize: 16 }} className="text-teal-700" />
                                                        ) : (
                                                            <KeyboardArrowRightOutlined sx={{ fontSize: 16 }} className="text-slate-400" />
                                                        )}
                                                        <div>
                                                            <div className="font-semibold text-slate-900">{d.doctorName}</div>
                                                            <div className="text-[11px] text-slate-500">{d.specialty}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <span className="font-bold text-slate-900">{d.uniquePatients}</span>
                                                    <div className="text-[10px] text-slate-500">
                                                        {d.newPatients} new · {d.returningPatients} ret
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <span className="font-semibold text-slate-800">{d.completedVisits}</span>
                                                    <span className="text-slate-400"> / {d.totalAppointments}</span>
                                                    {d.cancelledOrMissed > 0 && (
                                                        <div className="text-[10px] text-rose-600">{d.cancelledOrMissed} missed/canc</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-slate-700">
                                                    <div>{formatPKR(d.payments)}</div>
                                                    {d.refunds > 0 && (
                                                        <div className="text-[10px] text-rose-600">− {formatPKR(d.refunds)} ref</div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-rose-700">
                                                    {d.labCosts > 0 ? `− ${formatPKR(d.labCosts)}` : formatPKR(0)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                                                    {formatPKR(d.netAfterLab)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-medium text-slate-700">
                                                    {formatPKR(d.avgRevenuePerPatient)}
                                                </td>
                                                <td className="px-4 py-2.5 text-right">
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                                        {share}%
                                                    </span>
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr className="bg-slate-50/80">
                                                    <td colSpan={8} className="px-6 py-3">
                                                        <div className="space-y-2">
                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                <span className="text-xs font-bold text-slate-800">
                                                                    Patients treated by {d.doctorName} ({d.patientsList.length})
                                                                </span>
                                                                {d.topProcedures.length > 0 && (
                                                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                                                        <span className="text-slate-500">Top procedures:</span>
                                                                        {d.topProcedures.map((proc) => (
                                                                            <span
                                                                                key={proc.name}
                                                                                className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium"
                                                                            >
                                                                                {proc.name} ({proc.count})
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            {d.patientsList.length === 0 ? (
                                                                <p className="text-xs text-slate-500 py-2">No patient records linked in this period.</p>
                                                            ) : (
                                                                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                                                                    <table className="w-full text-xs text-left">
                                                                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                                                            <tr>
                                                                                <th className="px-3 py-2">Patient</th>
                                                                                <th className="px-3 py-2">Procedures</th>
                                                                                <th className="px-3 py-2 text-right">Visits</th>
                                                                                <th className="px-3 py-2">Last Activity</th>
                                                                                <th className="px-3 py-2 text-right">Net Paid</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100">
                                                                            {d.patientsList.map((pt) => (
                                                                                <tr key={pt.patientId} className="hover:bg-slate-50">
                                                                                    <td className="px-3 py-2">
                                                                                        <Link
                                                                                            href={`/admin/patients/${pt.patientId}`}
                                                                                            className="font-semibold text-teal-800 hover:underline"
                                                                                            onClick={(e) => e.stopPropagation()}
                                                                                        >
                                                                                            {pt.patientName}
                                                                                        </Link>
                                                                                        {pt.patientCode && (
                                                                                            <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                                                                #{pt.patientCode}
                                                                                            </span>
                                                                                        )}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-slate-600">
                                                                                        {pt.procedures.join(", ") || "—"}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-right font-medium text-slate-700">
                                                                                        {pt.visitsCount}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                                                                                        {formatKarachiDate(pt.lastVisitDate, "medium")}
                                                                                    </td>
                                                                                    <td className="px-3 py-2 text-right font-bold text-slate-900">
                                                                                        {formatPKR(pt.totalPaid)}
                                                                                    </td>
                                                                                </tr>
                                                                            ))}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Row 3: Top Treatments Chart + Operating Expense Categories */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Top procedures by revenue</h3>
                        <p className="text-[11px] text-slate-500">Highest-earning dental services and patient count in period</p>
                    </div>
                    <TreatmentRevenueChart data={data.treatmentBreakdown} />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">Operating expenses by category</h3>
                    {data.expenseBreakdown.length === 0 ? (
                        <p className="text-xs text-slate-500 py-10 text-center">No operating expenses recorded in this date range.</p>
                    ) : (
                        <div className="space-y-2.5 text-xs">
                            {data.expenseBreakdown.map((e) => {
                                const pct = data.expensesTotal > 0 ? Math.round((e.amount / data.expensesTotal) * 100) : 0;
                                return (
                                    <div key={e.category} className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <span className="font-medium text-slate-700">{getExpenseCategoryLabel(e.category)}</span>
                                            <span className="font-bold text-slate-900">
                                                {formatPKR(e.amount)} <span className="text-slate-400 font-normal">({pct}%)</span>
                                            </span>
                                        </div>
                                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                            <div className="h-full rounded-full bg-sky-600" style={{ width: `${pct}%` }} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Dental Lab Orders Deduction Ledger (Server-side Paginated) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">
                            Dental lab order deductions ({labOrdersPage.total})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                            Directly deducted from clinic revenue by lab work type, tooth specs, and vendor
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
                            {labOrdersPage.items.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="py-8 text-center text-slate-500">
                                        No priced dental lab orders in this period.
                                    </td>
                                </tr>
                            ) : (
                                labOrdersPage.items.map((o) => (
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
                                                <div className="text-[11px] text-emerald-700 font-medium">{o.treatmentName}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-700">{o.doctorName || "Unassigned"}</td>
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
                                            {o.notes && <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">{o.notes}</div>}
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
                <ServerPaginationBar
                    page={labOrdersPage.page}
                    pageSize={labOrdersPage.pageSize}
                    total={labOrdersPage.total}
                    totalPages={labOrdersPage.totalPages}
                    loading={labOrdersLoading}
                    onPageChange={(p) => fetchLabOrdersPage(p)}
                    onPageSizeChange={(sz) => fetchLabOrdersPage(1, sz)}
                />
            </div>

            {/* Operating Expenses Ledger (Server-side Paginated) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900">Operating expenses ledger ({expensesPage.total})</h3>
                        <p className="text-[11px] text-slate-500">Itemized clinic bills deducted from net revenue</p>
                    </div>
                    <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full">
                        − {formatPKR(data.expensesTotal)}
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Expense Title</th>
                                <th className="px-4 py-2.5">Category</th>
                                <th className="px-4 py-2.5">Vendor</th>
                                <th className="px-4 py-2.5">Method</th>
                                <th className="px-4 py-2.5 text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {expensesPage.items.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-8 text-center text-slate-500">
                                        No operating expenses recorded in this period.
                                    </td>
                                </tr>
                            ) : (
                                expensesPage.items.map((e) => (
                                    <tr key={e.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatKarachiDate(e.date, "medium")}</td>
                                        <td className="px-4 py-2.5">
                                            <div className="font-semibold text-slate-900">{e.title}</div>
                                            {e.notes && <div className="text-[11px] text-slate-400 truncate max-w-xs">{e.notes}</div>}
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-700">{getExpenseCategoryLabel(e.category)}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{e.vendor || "—"}</td>
                                        <td className="px-4 py-2.5 text-slate-600">{getPaymentMethodLabel(e.method)}</td>
                                        <td className="px-4 py-2.5 text-right font-bold text-rose-700 whitespace-nowrap">
                                            − {formatPKR(e.amount)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
                <ServerPaginationBar
                    page={expensesPage.page}
                    pageSize={expensesPage.pageSize}
                    total={expensesPage.total}
                    totalPages={expensesPage.totalPages}
                    loading={expensesLoading}
                    onPageChange={(p) => fetchExpensesPage(p)}
                    onPageSizeChange={(sz) => fetchExpensesPage(1, sz)}
                />
            </div>

            {/* Recent Payments & Refunds (Searchable, Filterable, Server-side Paginated) */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-slate-900">
                        Payments &amp; refunds ledger ({paymentsPage.total})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs no-print">
                        <div className="relative">
                            <SearchOutlined sx={{ fontSize: 15 }} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={paymentSearch}
                                onChange={(e) => setPaymentSearch(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") void fetchPaymentsPage(1, paymentsPage.pageSize, paymentSearch, paymentMethod);
                                }}
                                placeholder="Search patient, service, notes..."
                                className="h-8 w-52 rounded-xl border border-slate-200 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                            />
                        </div>
                        <select
                            aria-label="Filter by payment method"
                            value={paymentMethod}
                            onChange={(e) => {
                                const next = e.target.value;
                                setPaymentMethod(next);
                                void fetchPaymentsPage(1, paymentsPage.pageSize, paymentSearch, next);
                            }}
                            className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                            <option value="all">All Methods</option>
                            {ALL_PAYMENT_METHODS.map((m) => (
                                <option key={m.value} value={m.value}>
                                    {m.label}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            disabled={paymentsLoading}
                            onClick={() => fetchPaymentsPage(1, paymentsPage.pageSize, paymentSearch, paymentMethod)}
                            className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                        >
                            Filter
                        </button>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Patient</th>
                                <th className="px-4 py-2.5">Service</th>
                                <th className="px-4 py-2.5">Method</th>
                                <th className="px-4 py-2.5 text-right">Amount</th>
                                <th className="px-4 py-2.5 text-right no-print">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paymentsPage.items.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-8 text-center text-slate-500">
                                        No payments or refunds match this filter.
                                    </td>
                                </tr>
                            ) : (
                                paymentsPage.items.map((p) => {
                                    const isRef = p.type === "REFUND";
                                    const refundable = Math.max(0, p.amount - p.priorRefunded);
                                    return (
                                        <tr key={p.id} className="hover:bg-slate-50/60">
                                            <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatKarachiDate(p.date, "medium")}</td>
                                            <td className="px-4 py-2.5 font-semibold text-slate-900">{p.patientName}</td>
                                            <td className="px-4 py-2.5 text-slate-700">
                                                <div>{p.treatmentName}</div>
                                                {p.doctorName ? (
                                                    <span className="inline-block text-[10px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded mt-0.5">
                                                        {p.doctorName}
                                                    </span>
                                                ) : null}
                                                {p.notes ? <span className="block text-[11px] text-slate-400 truncate max-w-xs">{p.notes}</span> : null}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                {getPaymentMethodLabel(p.method)}
                                                {isRef ? (
                                                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                                        Refund
                                                    </span>
                                                ) : null}
                                            </td>
                                            <td className={`px-4 py-2.5 text-right font-bold whitespace-nowrap ${isRef ? "text-rose-700" : "text-slate-900"}`}>
                                                {isRef ? "− " : ""}
                                                {formatPKR(p.amount)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right no-print">
                                                {!isRef && refundable > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setRefundTarget({
                                                                id: p.id,
                                                                amount: refundable,
                                                                method: p.method,
                                                                treatmentName: p.treatmentName,
                                                            })
                                                        }
                                                        className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold cursor-pointer"
                                                    >
                                                        Refund
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
                <ServerPaginationBar
                    page={paymentsPage.page}
                    pageSize={paymentsPage.pageSize}
                    total={paymentsPage.total}
                    totalPages={paymentsPage.totalPages}
                    loading={paymentsLoading}
                    onPageChange={(p) => fetchPaymentsPage(p)}
                    onPageSizeChange={(sz) => fetchPaymentsPage(1, sz)}
                />
            </div>

            <RefundDialog target={refundTarget} onClose={() => setRefundTarget(null)} onSuccess={onRefunded} />
        </div>
    );
}
