"use client";

import EditOutlined from "@mui/icons-material/EditOutlined";
import DeleteOutlineOutlined from "@mui/icons-material/DeleteOutlineOutlined";
import LockOutlined from "@mui/icons-material/LockOutlined";
import { formatKarachiDate, formatPKR } from "@/lib/format";
import { getExpenseCategoryLabel, getPaymentMethodLabel } from "@/lib/constants/payment-methods";
import type { ExpenseRow } from "./types";

interface ExpensesTableProps {
    rows: ExpenseRow[];
    onEdit: (row: ExpenseRow) => void;
    onDelete: (row: ExpenseRow) => void;
}

export default function ExpensesTable({ rows, onEdit, onDelete }: ExpensesTableProps) {
    return (
        <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFAF9]/90 border-b border-[#E7E2D8] text-[#666666] font-semibold">
                        <tr>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Expense</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Method</th>
                            <th className="px-4 py-3 text-right">Amount</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {rows.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-[#666666]">
                                    No expenses recorded for the selected filters.
                                </td>
                            </tr>
                        ) : rows.map((row) => (
                            <tr key={row.id} className="hover:bg-[#FAFAF9] transition-colors">
                                <td className="px-4 py-3 text-[#525252] whitespace-nowrap">
                                    {formatKarachiDate(row.expenseDate, "medium")}
                                </td>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-[#111111]">{row.title}</p>
                                    {(row.vendor || row.notes) && (
                                        <p className="text-[11px] text-[#666666] truncate max-w-xs">
                                            {[row.vendor, row.notes].filter(Boolean).join(" · ")}
                                        </p>
                                    )}
                                </td>
                                <td className="px-4 py-3">
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F5F3EE] text-[#404040] border border-[#E7E2D8]">
                                        {getExpenseCategoryLabel(row.category)}
                                    </span>
                                </td>
                                <td className="px-4 py-3 text-[#404040] whitespace-nowrap">
                                    {getPaymentMethodLabel(row.method)}
                                </td>
                                <td className="px-4 py-3 text-right font-bold text-[#111111] whitespace-nowrap">
                                    {formatPKR(row.amount)}
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap">
                                    {row.isDayLocked ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] text-[#666666] font-medium" title="Day closed and locked">
                                            <LockOutlined sx={{ fontSize: 14 }} /> Locked
                                        </span>
                                    ) : (
                                        <div className="inline-flex items-center gap-1">
                                            <button type="button" onClick={() => onEdit(row)} aria-label={`Edit ${row.title}`} className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#F5F3EE] cursor-pointer">
                                                <EditOutlined sx={{ fontSize: 15 }} />
                                            </button>
                                            <button type="button" onClick={() => onDelete(row)} aria-label={`Delete ${row.title}`} className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer">
                                                <DeleteOutlineOutlined sx={{ fontSize: 15 }} />
                                            </button>
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
