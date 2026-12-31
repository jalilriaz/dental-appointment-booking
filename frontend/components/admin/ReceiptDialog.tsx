"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import Link from "next/link";
import {
    DEFAULT_RECEIPT_TEMPLATE,
    mergeReceiptTemplate,
    type ReceiptTemplateConfig,
} from "@/lib/services/receiptTemplate";
import {
    buildReceiptPrintHtml,
    computeAmountInWords,
    type NormalizedReceiptContext,
    type ReceiptLineItem,
    type ReceiptPaymentItem,
} from "@/lib/services/receiptPrintHtml";
import ReceiptDocument from "@/components/admin/receipt/ReceiptDocument";

export type { ReceiptPaymentItem, ReceiptLineItem };

export interface ReceiptData {
    receiptNumber?: string;
    invoiceNumber?: string;
    clinicName?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    doctorName?: string;
    operatory?: string;
    patientName: string;
    patientPhone?: string;
    patientId?: string;
    patientCode?: number | null; // MR# e.g. 1091
    patientAge?: string | null;
    patientGender?: string | null;
    treatmentName: string;
    appointmentDate: string;
    appointmentTime?: string;
    treatmentPrice: number; // Total agreed rate / sub-total
    discount: number;
    discountPercent?: number;
    amountPaid: number; // Amount in current transaction
    remainingBalance?: number;
    advanceAmount?: number;
    paymentMethod?: string;
    sessionNumber?: number | null;
    totalSessions?: number | null;
    payments?: ReceiptPaymentItem[];
    items?: ReceiptLineItem[];
    totalPaid?: number;
    dueAmount?: number;
    recordedBy?: string;
    invoiceNote?: string | null;
}

export default function ReceiptDialog({
    open,
    onOpenChange,
    data,
    autoPrint = false,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    data: ReceiptData | null;
    autoPrint?: boolean;
}) {
    const [clinicSettings, setClinicSettings] = useState<{
        clinicName?: string;
        clinicAddress?: string;
        landlinePhone?: string;
        mobilePhone?: string;
        pmdcRegNumber?: string;
        receiptFooter?: string;
        receiptTemplate?: unknown;
    }>({});
    const [leadDoctor, setLeadDoctor] = useState<{ name?: string; pmdcReg?: string }>({});
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const autoPrintedRef = useRef(false);

    useEffect(() => {
        if (!open) {
            autoPrintedRef.current = false;
            return;
        }
        let mounted = true;
        setSettingsLoaded(false);
        fetch("/api/settings/public")
            .then((res) => (res.ok ? res.json() : null))
            .then((res) => {
                if (!mounted) return;
                if (res?.settings) setClinicSettings(res.settings);
                if (res?.doctor) setLeadDoctor(res.doctor);
                setSettingsLoaded(true);
            })
            .catch(() => {
                if (mounted) setSettingsLoaded(true);
            });
        return () => {
            mounted = false;
        };
    }, [open]);

    const template: ReceiptTemplateConfig = useMemo(() => {
        const merged = mergeReceiptTemplate(clinicSettings.receiptTemplate);
        if (!merged.footerNote && clinicSettings.receiptFooter) {
            return { ...merged, footerNote: clinicSettings.receiptFooter };
        }
        return merged;
    }, [clinicSettings.receiptTemplate, clinicSettings.receiptFooter]);

    const normalizedCtx: NormalizedReceiptContext | null = useMemo(() => {
        if (!data) return null;

        const clinicName = data.clinicName || clinicSettings.clinicName || "Elite Dental & Aesthetic Centre";
        const clinicAddress =
            data.clinicAddress ||
            clinicSettings.clinicAddress ||
            "Office# 6, 1st Floor, Doctors Plaza, G-8 Markaz (next to IDC), Islamabad";
        const phones = [clinicSettings.landlinePhone, clinicSettings.mobilePhone]
            .filter(Boolean)
            .join(", ");
        const clinicPhones = data.clinicPhone || phones || "051-2340093, 0303-5080011";
        const pmdcReg = clinicSettings.pmdcRegNumber || leadDoctor.pmdcReg || "-";
        const doctorName = data.doctorName || leadDoctor.name || "Attending Dentist";
        const recordedBy = data.recordedBy || doctorName;

        const items: ReceiptLineItem[] =
            data.items && data.items.length > 0
                ? data.items
                : [
                      {
                          description: data.treatmentName,
                          detail:
                              data.sessionNumber && data.totalSessions
                                  ? `Session ${data.sessionNumber} of ${data.totalSessions}`
                                  : undefined,
                          rate: data.treatmentPrice,
                          quantity: 1,
                          discount: data.discount || 0,
                          amount: data.treatmentPrice,
                      },
                  ];

        const subTotal =
            data.items && data.items.length > 0
                ? items.reduce((sum, it) => sum + it.rate * it.quantity, 0)
                : data.treatmentPrice;

        const discount = data.discount || 0;
        const grandTotal = Math.max(0, subTotal - discount);

        const payments: ReceiptPaymentItem[] =
            data.payments && data.payments.length > 0
                ? data.payments
                : data.amountPaid > 0
                  ? [
                        {
                            date: data.appointmentDate || new Date().toISOString(),
                            method: data.paymentMethod || "CASH",
                            amount: data.amountPaid,
                        },
                    ]
                  : [];

        const paidAmount =
            typeof data.totalPaid === "number"
                ? data.totalPaid
                : Math.max(
                      0,
                      payments.reduce((sum, p) => {
                          const amt = Number(p.amount) || 0;
                          return sum + (p.type === "REFUND" ? -amt : amt);
                      }, 0)
                  );

        const dueAmount =
            typeof data.dueAmount === "number"
                ? Math.max(0, data.dueAmount)
                : Math.max(0, grandTotal - paidAmount);
        const advanceAmount =
            typeof data.advanceAmount === "number"
                ? Math.max(0, data.advanceAmount)
                : Math.max(0, paidAmount - grandTotal);

        const invoiceNumber =
            data.invoiceNumber ||
            data.receiptNumber ||
            (data.patientCode ? `10${String(data.patientCode).padStart(4, "0")}` : `INV-${Date.now().toString().slice(-6)}`);

        const mrNumber = data.patientCode
            ? String(data.patientCode)
            : data.patientId
              ? data.patientId.slice(0, 6).toUpperCase()
              : "—";

        const ageGender = [data.patientAge, data.patientGender].filter(Boolean).join(" / ") || undefined;
        const dateLabel = [data.appointmentDate, data.appointmentTime].filter(Boolean).join(" · ");

        return {
            clinicName,
            clinicAddress,
            clinicPhones,
            pmdcReg,
            invoiceNumber,
            mrNumber,
            patientName: data.patientName,
            patientPhone: data.patientPhone,
            patientAgeGender: ageGender,
            doctorName,
            recordedBy,
            dateLabel,
            items,
            subTotal,
            discount,
            grandTotal,
            paidAmount,
            dueAmount,
            advanceAmount,
            payments,
            invoiceNote: data.invoiceNote || null,
            amountInWords: computeAmountInWords(paidAmount > 0 ? paidAmount : grandTotal),
        };
    }, [data, clinicSettings, leadDoctor]);

    const handlePrint = useCallback(() => {
        if (!normalizedCtx) return;
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const width = template.paperSize === "THERMAL_80MM" ? 380 : 680;
        const printWindow = window.open("", "_blank", `width=${width},height=820`);
        if (!printWindow) return;

        printWindow.document.write(buildReceiptPrintHtml(normalizedCtx, template, origin));
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
            printWindow.print();
        }, 250);
    }, [normalizedCtx, template]);

    useEffect(() => {
        if (open && autoPrint && settingsLoaded && normalizedCtx && !autoPrintedRef.current) {
            autoPrintedRef.current = true;
            handlePrint();
        }
    }, [open, autoPrint, settingsLoaded, normalizedCtx, handlePrint]);

    if (!data || !normalizedCtx) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] shadow-2xl max-h-[92vh] overflow-y-auto">
                <DialogHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2 pr-8">
                        <DialogTitle className="flex items-center gap-2 text-[#111111] text-base font-extrabold">
                            <ReceiptLongOutlinedIcon className="size-5 text-[#8A5E00]" />
                            <span>Payment Receipt</span>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                {template.preset === "modern"
                                    ? "Modern Clinical"
                                    : template.preset === "ink-saver"
                                      ? "Ink-Saver B&W"
                                      : "80mm Thermal"}
                            </span>
                        </DialogTitle>
                        <Link
                            href="/admin/settings#receipt-template"
                            className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-[#666666] hover:text-[#111111]"
                        >
                            <TuneOutlinedIcon sx={{ fontSize: 14 }} />
                            <span>Customize template</span>
                        </Link>
                    </div>
                </DialogHeader>

                <div className="py-1">
                    <ReceiptDocument ctx={normalizedCtx} template={template} />
                </div>

                <DialogFooter className="pt-3 border-t border-[#E7E2D8] flex-row justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE] text-xs h-9"
                    >
                        Close
                    </Button>
                    <Button
                        type="button"
                        onClick={handlePrint}
                        className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold h-9 px-5 gap-1.5 cursor-pointer"
                    >
                        <PrintOutlinedIcon sx={{ fontSize: 16 }} />
                        <span>Print Receipt</span>
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
