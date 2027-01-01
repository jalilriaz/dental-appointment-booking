"use client";

import { useState } from "react";
import { formatKarachiDate } from "@/lib/format";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import AttachMoneyOutlinedIcon from "@mui/icons-material/AttachMoneyOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import KeyboardArrowDownOutlinedIcon from "@mui/icons-material/KeyboardArrowDownOutlined";
import KeyboardArrowUpOutlinedIcon from "@mui/icons-material/KeyboardArrowUpOutlined";
import { Badge } from "@/components/ui/badge";
import RecordPayment from "@/components/admin/patients/RecordPayment";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPKR } from "@/lib/utils";
import {

    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

interface Payment {
    id: string;
    amount: number;
    date: string; // ISO string
    method: string;
    notes: string | null;
    appointment?: {
        treatment: { name: string };
    } | null;
}

interface PatientTreatment {
    id: string;
    totalCost: number;
    status: "ONGOING" | "COMPLETED" | "FULLY_PAID";
    startDate: string; // ISO string
    treatment: {
        name: string;
        description: string | null;
    };
    payments: Payment[];
}

interface PatientBillingHistoryProps {
    treatments: PatientTreatment[];
}



export default function PatientBillingHistory({ treatments }: PatientBillingHistoryProps) {
    const [expandedId, setExpandedId] = useState<string | null>(treatments[0]?.id || null);

    if (treatments.length === 0) {
        return (
            <Card className="bg-white border border-[#E7E2D8] rounded-2xl shadow-xs">
                <CardContent className="py-8 text-center text-[#666666]">
                    <CreditCardOutlinedIcon className="size-10 mx-auto mb-3 opacity-40 text-[#737373]" />
                    <p className="font-medium">No billing history available.</p>
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-6">
            {treatments.map((pt) => {
                const totalPaid = pt.payments.reduce((sum, p) => sum + p.amount, 0);
                const remaining = pt.totalCost - totalPaid;
                const progress = Math.min((totalPaid / pt.totalCost) * 100, 100);
                const isExpanded = expandedId === pt.id;

                return (
                    <Card key={pt.id} className="bg-white border border-[#E7E2D8] rounded-2xl shadow-xs overflow-hidden">
                        <div
                            className="p-6 cursor-pointer hover:bg-[#FAFAF9] transition-colors"
                            onClick={() => setExpandedId(isExpanded ? null : pt.id)}
                        >
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                {/* Header Info */}
                                <div className="flex items-start gap-4">
                                    <div className={`p-3 rounded-xl border ${pt.status === "FULLY_PAID"
                                        ? "bg-emerald-50 text-emerald-600 border-emerald-100"
                                        : "bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1]"
                                        }`}>
                                        {pt.status === "FULLY_PAID" ? <CheckCircleOutlineOutlinedIcon className="size-6" /> : <AttachMoneyOutlinedIcon className="size-6" />}
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-[#111111] flex items-center gap-2">
                                            {pt.treatment.name}
                                            {pt.status === "FULLY_PAID" && (
                                                <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-[10px]">
                                                    Paid in Full
                                                </Badge>
                                            )}
                                            {pt.status === "ONGOING" && (
                                                <Badge variant="secondary" className="bg-[#FFFDF2] text-[#8A5E00] border-[#EADBC1] font-bold text-[10px]">
                                                    Ongoing
                                                </Badge>
                                            )}
                                        </h3>
                                        <p className="text-sm text-[#666666] font-medium flex items-center gap-2 mt-1">
                                            <CalendarTodayOutlinedIcon className="size-3.5 text-[#8A5E00]" />
                                            Started {formatKarachiDate(pt.startDate, "medium")}
                                        </p>
                                    </div>
                                </div>

                                {/* Financial Summary */}
                                <div className="flex items-center gap-6 text-right">
                                    <div>
                                        <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Total Cost</p>
                                        <p className="text-lg font-extrabold text-[#111111]">{formatPKR(pt.totalCost)}</p>
                                    </div>
                                    <div className="hidden sm:block w-px h-8 bg-[#E7E2D8]" />
                                    <div>
                                        <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Paid</p>
                                        <p className="text-lg font-extrabold text-emerald-700">{formatPKR(totalPaid)}</p>
                                    </div>
                                    <div className="hidden sm:block w-px h-8 bg-[#E7E2D8]" />
                                    <div>
                                        <p className="text-xs font-bold text-[#666666] uppercase tracking-wider">Remaining</p>
                                        <p className={`text-lg font-extrabold ${remaining > 0 ? "text-amber-800" : "text-[#737373]"}`}>
                                            {formatPKR(remaining)}
                                        </p>
                                    </div>
                                    <div className="ml-2 text-[#737373]">
                                        {isExpanded ? <KeyboardArrowUpOutlinedIcon className="size-5" /> : <KeyboardArrowDownOutlinedIcon className="size-5" />}
                                    </div>
                                </div>
                            </div>

                            {/* Progress Bar */}
                            <div className="mt-4 h-2 w-full bg-[#F5F3EE] border border-[#E7E2D8]/60 rounded-full overflow-hidden">
                                <div
                                    className={`h-full transition-all duration-500 ${remaining <= 0 ? "bg-emerald-600" : "bg-[#0A0A0A]"
                                        }`}
                                    style={{ width: `${progress}%` }}
                                />
                            </div>

                            {/* Record Payment Button (Only if remaining balance > 0) */}
                            {remaining > 0 && (
                                <div className="mt-4 flex justify-end">
                                    <RecordPayment
                                        treatmentPlanId={pt.id}
                                        treatmentName={pt.treatment.name}
                                        remainingBalance={remaining}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Expanded Payment History */}
                        {isExpanded && (
                            <div className="border-t border-[#E7E2D8] bg-[#FAFAF9] animate-in slide-in-from-top-2">
                                <div className="p-6">
                                    <h4 className="text-sm font-bold text-[#111111] mb-4 flex items-center gap-2">
                                        <AccessTimeOutlinedIcon className="size-4 text-[#8A5E00]" /> Payment History
                                    </h4>
                                    {pt.payments.length === 0 ? (
                                        <p className="text-sm text-[#666666] italic">No payments recorded yet.</p>
                                    ) : (
                                        <div className="rounded-xl border border-[#E7E2D8] bg-white overflow-hidden shadow-xs">
                                            <Table>
                                                <TableHeader className="bg-[#FAFAF9]/90 border-b border-[#E7E2D8]">
                                                    <TableRow className="border-[#E7E2D8] hover:bg-transparent">
                                                        <TableHead className="text-[11px] font-bold text-[#666666] uppercase tracking-wider">Date</TableHead>
                                                        <TableHead className="text-[11px] font-bold text-[#666666] uppercase tracking-wider">Amount</TableHead>
                                                        <TableHead className="text-[11px] font-bold text-[#666666] uppercase tracking-wider">Method</TableHead>
                                                        <TableHead className="text-[11px] font-bold text-[#666666] uppercase tracking-wider">Notes</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody className="divide-y divide-[#F0ECE3]">
                                                    {pt.payments.map((payment) => (
                                                        <TableRow key={payment.id} className="border-[#F0ECE3] hover:bg-[#FAFAF9] transition-colors">
                                                            <TableCell className="text-[#262626] font-semibold text-sm">
                                                                {formatKarachiDate(payment.date, "medium")}
                                                            </TableCell>
                                                            <TableCell className="text-emerald-700 font-bold text-sm">
                                                                {formatPKR(payment.amount)}
                                                            </TableCell>
                                                            <TableCell className="text-xs">
                                                                <Badge variant="outline" className="border-[#E7E2D8] bg-[#F5F3EE] text-[#404040] font-semibold">
                                                                    {payment.method}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-[#525252] text-sm max-w-[200px] truncate">
                                                                {payment.notes || "—"}
                                                            </TableCell>
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                            </Table>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </Card>
                );
            })}
        </div>
    );
}
