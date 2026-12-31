"use client";

import React from "react";
import { formatDate, formatPKR } from "@/lib/utils";
import { getPaymentMethodLabel } from "@/lib/constants/payment-methods";
import type { ReceiptTemplateConfig } from "@/lib/services/receiptTemplate";
import type { NormalizedReceiptContext } from "@/lib/services/receiptPrintHtml";

interface ReceiptDocumentProps {
    ctx: NormalizedReceiptContext;
    template: ReceiptTemplateConfig;
}

export default function ReceiptDocument({ ctx, template }: ReceiptDocumentProps) {
    const isThermal = template.preset === "thermal" || template.paperSize === "THERMAL_80MM";
    const isInkSaver = template.preset === "ink-saver";
    const isMonochrome = isThermal || isInkSaver;

    const headerTitle = template.headerTitle.trim() || ctx.clinicName;
    const footerText = template.footerNote.trim();

    const paymentModesText =
        ctx.payments.length > 0
            ? ctx.payments
                  .map((p) => {
                      const label = getPaymentMethodLabel(p.method);
                      const prefix = p.type === "REFUND" ? "Refund " : "";
                      return ctx.payments.length > 1
                          ? `${prefix}${label} (${formatPKR(p.amount)})`
                          : `${prefix}${label}`;
                  })
                  .join(" + ")
            : "Unpaid";

    const statusBadge =
        ctx.dueAmount <= 0 && ctx.paidAmount > 0
            ? "PAID"
            : ctx.paidAmount > 0
              ? "PARTIALLY PAID"
              : "UNPAID";

    return (
        <div
            className={`bg-white text-[#111111] border border-[#E7E2D8] rounded-2xl shadow-xs mx-auto transition-all ${
                isThermal ? "max-w-[320px] p-4 text-[11px]" : "max-w-[560px] p-5 sm:p-6 text-xs"
            }`}
        >
            {/* Header */}
            <div
                className={`text-center pb-3 mb-3 ${
                    isThermal
                        ? "border-b border-dashed border-slate-700"
                        : isInkSaver
                          ? "border-b-2 border-slate-900"
                          : "border-b-2 border-[#CA8A04]"
                }`}
            >
                {template.showLogo && (
                    <img
                        src="/logo-transparent.png"
                        alt="Clinic Logo"
                        className={`mx-auto mb-1.5 object-contain ${
                            isThermal ? "h-9 w-9" : "h-12 w-12"
                        } ${isMonochrome ? "grayscale" : ""}`}
                        onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                    />
                )}
                <h2 className={`font-black tracking-tight text-[#0A0A0A] ${isThermal ? "text-sm" : "text-lg"}`}>
                    {headerTitle}
                </h2>
                {template.headerSubtitle && (
                    <p
                        className={`font-semibold mt-0.5 ${
                            isThermal ? "text-[10px]" : "text-[11px]"
                        } ${isMonochrome ? "text-[#404040]" : "text-[#8A5E00]"}`}
                    >
                        {template.headerSubtitle}
                    </p>
                )}
                {template.showAddress && (
                    <p className="text-[10.5px] text-[#666666] mt-1 leading-snug">{ctx.clinicAddress}</p>
                )}
                {template.showPhones && (
                    <p className="text-[10.5px] text-[#525252] font-medium mt-0.5">
                        Phone: {ctx.clinicPhones}
                    </p>
                )}
                {template.showPmdcReg && ctx.pmdcReg && ctx.pmdcReg !== "-" && (
                    <p className="text-[10.5px] text-[#666666] mt-0.5">
                        PMDC Reg #: <strong className="text-[#262626]">{ctx.pmdcReg}</strong>
                    </p>
                )}
            </div>

            {/* Patient & Invoice Metadata */}
            <div
                className={`${
                    isThermal
                        ? "space-y-1 pb-2.5 mb-3 border-b border-dashed border-slate-400"
                        : `grid grid-cols-2 gap-3 p-3 mb-3.5 rounded-xl border border-[#E7E2D8] ${
                              isInkSaver ? "bg-white" : "bg-[#FAFAF9]"
                          }`
                } text-[11px]`}
            >
                <div className="space-y-0.5">
                    <p>
                        <span className="text-[#666666] font-semibold">Patient: </span>
                        <strong className="text-[#111111]">{ctx.patientName}</strong>
                    </p>
                    {template.showPatientMrn && (
                        <p>
                            <span className="text-[#666666] font-semibold">MR#: </span>
                            <strong className="text-[#111111] font-mono">{ctx.mrNumber}</strong>
                        </p>
                    )}
                    {template.showPatientPhone && ctx.patientPhone && (
                        <p>
                            <span className="text-[#666666] font-semibold">Phone: </span>
                            <strong className="text-[#111111]">{ctx.patientPhone}</strong>
                        </p>
                    )}
                    {template.showPatientAgeGender && ctx.patientAgeGender && (
                        <p>
                            <span className="text-[#666666] font-semibold">Age / Gender: </span>
                            <strong className="text-[#111111]">{ctx.patientAgeGender}</strong>
                        </p>
                    )}
                </div>

                <div className={`space-y-0.5 ${isThermal ? "" : "text-right"}`}>
                    <p>
                        <span className="text-[#666666] font-semibold">Date: </span>
                        <strong className="text-[#111111]">{ctx.dateLabel}</strong>
                    </p>
                    {template.showInvoiceNumber && (
                        <p>
                            <span className="text-[#666666] font-semibold">Invoice #: </span>
                            <strong className="text-[#111111] font-mono">{ctx.invoiceNumber}</strong>
                        </p>
                    )}
                    {template.showDoctorName && (
                        <p>
                            <span className="text-[#666666] font-semibold">Doctor: </span>
                            <strong className="text-[#111111]">{ctx.doctorName}</strong>
                        </p>
                    )}
                    <div className="pt-0.5">
                        <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-extrabold uppercase tracking-wider border ${
                                isMonochrome
                                    ? "bg-white border-slate-900 text-[#111111]"
                                    : ctx.dueAmount <= 0 && ctx.paidAmount > 0
                                      ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                                      : ctx.paidAmount > 0
                                        ? "bg-amber-50 border-amber-300 text-amber-800"
                                        : "bg-rose-50 border-rose-300 text-rose-800"
                            }`}
                        >
                            {statusBadge}
                        </span>
                    </div>
                </div>
            </div>

            {/* Itemized Services Table */}
            <table className="w-full border-collapse mb-3.5 text-[11px]">
                <thead>
                    <tr
                        className={`text-[10px] font-extrabold uppercase tracking-wide text-[#262626] ${
                            isMonochrome
                                ? "bg-white border-y-2 border-slate-900"
                                : "bg-[#FFFDF2]/90 border-t border-[#EADBC1] border-b-2 border-b-[#CA8A04]"
                        }`}
                    >
                        <th className="py-2 px-2 text-left">Description</th>
                        {template.showQuantityColumns ? (
                            <>
                                <th className="py-2 px-2 text-right whitespace-nowrap">Rate (Rs.)</th>
                                <th className="py-2 px-1.5 text-center">Qty</th>
                                <th className="py-2 px-2 text-right whitespace-nowrap">Amount</th>
                            </>
                        ) : (
                            <th className="py-2 px-2 text-right whitespace-nowrap">Amount</th>
                        )}
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE3]">
                    {ctx.items.map((item, idx) => (
                        <tr key={`${item.description}-${idx}`}>
                            <td className="py-2 px-2 align-top">
                                <div className="font-bold text-[#111111]">{item.description}</div>
                                {item.detail && (
                                    <div className="text-[10px] text-[#666666] mt-0.5">{item.detail}</div>
                                )}
                                {item.performedBy && template.showDoctorName && (
                                    <div className="text-[10px] text-[#666666]">By: {item.performedBy}</div>
                                )}
                            </td>
                            {template.showQuantityColumns ? (
                                <>
                                    <td className="py-2 px-2 text-right whitespace-nowrap align-top text-[#404040]">
                                        {item.rate.toLocaleString("en-PK")}
                                    </td>
                                    <td className="py-2 px-1.5 text-center whitespace-nowrap align-top text-[#404040]">
                                        {item.quantity}
                                    </td>
                                    <td className="py-2 px-2 text-right whitespace-nowrap align-top font-bold text-[#111111]">
                                        {item.amount.toLocaleString("en-PK")}
                                    </td>
                                </>
                            ) : (
                                <td className="py-2 px-2 text-right whitespace-nowrap align-top font-bold text-[#111111]">
                                    {formatPKR(item.amount)}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>

            {/* Totals & Payment Footer */}
            <div
                className={`pt-2.5 border-t border-[#E7E2D8] ${
                    isThermal ? "space-y-3" : "grid grid-cols-12 gap-4 items-start"
                }`}
            >
                <div className={isThermal ? "space-y-1.5" : "col-span-7 space-y-1.5 text-[11px]"}>
                    {template.showAmountInWords && (
                        <div>
                            <span className="text-[#666666] font-semibold block text-[10px]">
                                Amount in Words:
                            </span>
                            <span className="font-bold text-[#111111] leading-snug block">
                                {ctx.amountInWords}
                            </span>
                        </div>
                    )}
                    {template.showPaymentBreakdown && (
                        <p>
                            <span className="text-[#666666] font-semibold">Payment Mode: </span>
                            <strong className="text-[#111111]">{paymentModesText}</strong>
                        </p>
                    )}
                    {template.showRecordedBy && (
                        <p>
                            <span className="text-[#666666] font-semibold">Recorded By: </span>
                            <strong className="text-[#111111]">{ctx.recordedBy}</strong>
                        </p>
                    )}
                    {ctx.invoiceNote && (
                        <p className="text-[10.5px] text-[#525252] pt-0.5">
                            <span className="font-semibold">Note:</span> {ctx.invoiceNote}
                        </p>
                    )}
                    {template.showPaymentBreakdown && ctx.payments.length > 1 && (
                        <div className="pt-1.5 mt-1.5 border-t border-dashed border-[#E7E2D8] space-y-0.5">
                            <p className="text-[9.5px] font-extrabold uppercase text-[#666666]">
                                Payment Split / Ledger
                            </p>
                            {ctx.payments.map((p, idx) => {
                                const isRef = p.type === "REFUND";
                                return (
                                    <div
                                        key={p.id || idx}
                                        className={`flex items-center justify-between text-[10.5px] ${
                                            isRef ? "text-rose-700" : "text-[#404040]"
                                        }`}
                                    >
                                        <span>
                                            {formatDate(p.date, "short")} · {getPaymentMethodLabel(p.method)}
                                            {isRef ? " (Refund)" : ""}
                                        </span>
                                        <span className="font-bold">
                                            {isRef ? "− " : ""}
                                            {formatPKR(p.amount)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className={isThermal ? "space-y-1" : "col-span-5 space-y-1 text-[11px]"}>
                    <div className="flex justify-between text-[#525252]">
                        <span>Sub-Total</span>
                        <span className="font-semibold text-[#111111]">{formatPKR(ctx.subTotal)}</span>
                    </div>
                    {ctx.discount > 0 && (
                        <div className="flex justify-between text-[#525252]">
                            <span>Discount</span>
                            <span className="font-semibold text-rose-700">− {formatPKR(ctx.discount)}</span>
                        </div>
                    )}
                    <div className="flex justify-between py-1 my-1 border-y border-slate-900 font-black text-[#0A0A0A] text-xs">
                        <span>Grand Total</span>
                        <span>{formatPKR(ctx.grandTotal)}</span>
                    </div>
                    <div
                        className={`flex justify-between font-extrabold ${
                            isMonochrome ? "text-[#0A0A0A]" : "text-[#8A5E00]"
                        }`}
                    >
                        <span>Paid Amount</span>
                        <span>{formatPKR(ctx.paidAmount)}</span>
                    </div>
                    {template.showBalanceSummary && ctx.dueAmount > 0 && (
                        <div className="flex justify-between font-extrabold text-rose-700">
                            <span>Balance Due</span>
                            <span>{formatPKR(ctx.dueAmount)}</span>
                        </div>
                    )}
                    {template.showBalanceSummary && ctx.advanceAmount > 0 && (
                        <div className="flex justify-between font-extrabold text-emerald-700">
                            <span>Advance Credit</span>
                            <span>{formatPKR(ctx.advanceAmount)}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Signature Line */}
            {template.showSignatureLine && (
                <div className="mt-8 flex justify-end">
                    <div className="w-44 text-center border-t border-slate-500 pt-1 text-[10px] font-bold text-[#525252]">
                        {template.signatureLabel || "Authorized Signature"}
                    </div>
                </div>
            )}

            {/* Footer */}
            {(footerText || template.termsLine) && (
                <div className="mt-4 pt-3 border-t border-dashed border-[#E7E2D8] text-center text-[10px] text-[#666666] space-y-0.5">
                    {footerText && <p>{footerText}</p>}
                    {template.termsLine && <p className="italic text-[9.5px]">{template.termsLine}</p>}
                </div>
            )}
        </div>
    );
}
