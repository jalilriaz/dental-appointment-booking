"use client";

import { useState, useMemo } from "react";
import { toast } from "sonner";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import SaveOutlined from "@mui/icons-material/SaveOutlined";
import PrintOutlined from "@mui/icons-material/PrintOutlined";
import RestartAltOutlined from "@mui/icons-material/RestartAltOutlined";
import {
    DEFAULT_RECEIPT_TEMPLATE,
    type ReceiptPaperSize,
    type ReceiptTemplateConfig,
    type ReceiptThemePreset,
} from "@/lib/services/receiptTemplate";
import {
    buildReceiptPrintHtml,
    computeAmountInWords,
    type NormalizedReceiptContext,
} from "@/lib/services/receiptPrintHtml";
import ReceiptDocument from "@/components/admin/receipt/ReceiptDocument";

interface ReceiptTemplateCardProps {
    initialTemplate: ReceiptTemplateConfig;
    clinicMeta: {
        clinicName: string;
        clinicAddress: string;
        clinicPhones: string;
        pmdcReg: string;
        doctorName: string;
    };
}

const PRESET_OPTIONS: { value: ReceiptThemePreset; label: string; desc: string }[] = [
    { value: "modern", label: "Modern Clinical", desc: "Refined Elite Dental look" },
    { value: "ink-saver", label: "Ink-Saver B&W", desc: "Crisp monochrome laser slip" },
    { value: "thermal", label: "80mm Thermal", desc: "Compact POS receipt roll" },
];

const PAPER_OPTIONS: { value: ReceiptPaperSize; label: string }[] = [
    { value: "A5", label: "A5 (Half-Page)" },
    { value: "A4", label: "A4 (Full Page)" },
    { value: "THERMAL_80MM", label: "80mm Thermal Roll" },
];

const TOGGLE_ITEMS: { key: keyof ReceiptTemplateConfig; label: string }[] = [
    { key: "showLogo", label: "Clinic Logo" },
    { key: "showAddress", label: "Clinic Address" },
    { key: "showPhones", label: "Phone Numbers" },
    { key: "showPmdcReg", label: "PMDC Reg #" },
    { key: "showPatientMrn", label: "Patient MR#" },
    { key: "showPatientAgeGender", label: "Age & Gender" },
    { key: "showPatientPhone", label: "Patient Phone" },
    { key: "showDoctorName", label: "Attending Doctor" },
    { key: "showInvoiceNumber", label: "Invoice #" },
    { key: "showQuantityColumns", label: "Rate × Qty Columns" },
    { key: "showAmountInWords", label: "Amount in Words (PKR)" },
    { key: "showPaymentBreakdown", label: "Payment Mode / Split" },
    { key: "showRecordedBy", label: "Recorded By" },
    { key: "showBalanceSummary", label: "Balance Due / Advance" },
    { key: "showSignatureLine", label: "Signature Line" },
];

export default function ReceiptTemplateCard({
    initialTemplate,
    clinicMeta,
}: ReceiptTemplateCardProps) {
    const [tpl, setTpl] = useState<ReceiptTemplateConfig>(initialTemplate);
    const [saving, setSaving] = useState(false);

    const sampleCtx: NormalizedReceiptContext = useMemo(
        () => ({
            clinicName: clinicMeta.clinicName,
            clinicAddress: clinicMeta.clinicAddress,
            clinicPhones: clinicMeta.clinicPhones,
            pmdcReg: clinicMeta.pmdcReg,
            invoiceNumber: "100124",
            mrNumber: "1091",
            patientName: "Sample Patient",
            patientPhone: "0300-1234567",
            patientAgeGender: "36 Y / Male",
            doctorName: clinicMeta.doctorName,
            recordedBy: clinicMeta.doctorName,
            dateLabel: "Dec 23, 2026 · 2:30 PM",
            items: [
                {
                    description: "Zirconia Crown",
                    detail: "Upper anterior aesthetic restoration",
                    rate: 23000,
                    quantity: 5,
                    amount: 115000,
                },
                {
                    description: "Basic Scaling & Polishing",
                    rate: 2500,
                    quantity: 1,
                    amount: 2500,
                },
            ],
            subTotal: 117500,
            discount: 2500,
            grandTotal: 115000,
            paidAmount: 115000,
            dueAmount: 0,
            advanceAmount: 0,
            payments: [{ date: new Date().toISOString(), method: "CASH", amount: 115000 }],
            invoiceNote: null,
            amountInWords: computeAmountInWords(115000),
        }),
        [clinicMeta]
    );

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch("/api/settings/receipt-template", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ template: tpl }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Failed to save receipt template.");
            toast.success("Receipt template saved! All future prints will use this layout.");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save receipt template.");
        } finally {
            setSaving(false);
        }
    };

    const handleTestPrint = () => {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const width = tpl.paperSize === "THERMAL_80MM" ? 380 : 680;
        const win = window.open("", "_blank", `width=${width},height=820`);
        if (!win) return;
        win.document.write(buildReceiptPrintHtml(sampleCtx, tpl, origin));
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 250);
    };

    return (
        <section
            id="receipt-template"
            className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E7E2D8] shadow-2xs space-y-6"
        >
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#F0ECE3]">
                <div className="flex items-start gap-3.5">
                    <div className="size-11 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1] flex items-center justify-center text-[#8A5E00] shrink-0">
                        <ReceiptLongOutlined sx={{ fontSize: 22 }} />
                    </div>
                    <div>
                        <h2 className="text-base sm:text-lg font-black text-[#111111] tracking-tight">
                            Bill &amp; Payment Receipt Template
                        </h2>
                        <p className="text-xs text-[#666666] font-medium mt-0.5">
                            Customize receipt layout, paper size, header/footer text, and visible fields for both Admin &amp; Receptionist printing.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setTpl({ ...DEFAULT_RECEIPT_TEMPLATE })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] text-xs font-bold text-[#404040] cursor-pointer"
                    >
                        <RestartAltOutlined sx={{ fontSize: 15 }} />
                        <span>Reset</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleTestPrint}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EADBC1] bg-[#FFFDF2] hover:bg-[#FEF3C7] text-xs font-bold text-[#8A5E00] cursor-pointer"
                    >
                        <PrintOutlined sx={{ fontSize: 15 }} />
                        <span>Test Print</span>
                    </button>
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                        <SaveOutlined sx={{ fontSize: 15 }} />
                        <span>{saving ? "Saving..." : "Save Template"}</span>
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left: Controls */}
                <div className="xl:col-span-6 space-y-5 text-xs">
                    {/* Preset Selector */}
                    <div className="space-y-2">
                        <label className="block font-extrabold text-[#404040]">Receipt Style Preset</label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {PRESET_OPTIONS.map((opt) => {
                                const active = tpl.preset === opt.value;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() =>
                                            setTpl((prev) => ({
                                                ...prev,
                                                preset: opt.value,
                                                paperSize:
                                                    opt.value === "thermal"
                                                        ? "THERMAL_80MM"
                                                        : prev.paperSize === "THERMAL_80MM"
                                                          ? "A5"
                                                          : prev.paperSize,
                                            }))
                                        }
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                            active
                                                ? "border-[#CA8A04] bg-[#FFFDF2] ring-1 ring-[#FFD700]/40"
                                                : "border-[#E7E2D8] bg-white hover:border-[#D6D0C4]"
                                        }`}
                                    >
                                        <p className={`font-extrabold ${active ? "text-[#8A5E00]" : "text-[#111111]"}`}>
                                            {opt.label}
                                        </p>
                                        <p className="text-[10.5px] text-[#666666] mt-0.5">{opt.desc}</p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Paper Size */}
                    <div className="space-y-1.5">
                        <label className="block font-extrabold text-[#404040]">Printer Paper Size</label>
                        <div className="flex flex-wrap gap-2">
                            {PAPER_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setTpl((prev) => ({ ...prev, paperSize: opt.value }))}
                                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                                        tpl.paperSize === opt.value
                                            ? "bg-slate-900 text-white border-slate-900"
                                            : "bg-white text-[#404040] border-[#E7E2D8] hover:bg-[#FAFAF9]"
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Header & Footer Text */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="block font-bold text-[#404040]">
                                Header Title Override <span className="text-[#737373] font-normal">(optional)</span>
                            </label>
                            <input
                                type="text"
                                value={tpl.headerTitle}
                                onChange={(e) => setTpl((p) => ({ ...p, headerTitle: e.target.value }))}
                                placeholder={clinicMeta.clinicName}
                                className="w-full h-9 px-3 rounded-xl border border-[#E7E2D8] text-xs font-medium focus:outline-none focus:border-[#CA8A04]"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="block font-bold text-[#404040]">Header Subtitle / Tagline</label>
                            <input
                                type="text"
                                value={tpl.headerSubtitle}
                                onChange={(e) => setTpl((p) => ({ ...p, headerSubtitle: e.target.value }))}
                                placeholder="Dental & Aesthetic Care · Clinical Receipt"
                                className="w-full h-9 px-3 rounded-xl border border-[#E7E2D8] text-xs font-medium focus:outline-none focus:border-[#CA8A04]"
                            />
                        </div>
                    </div>

                    <div className="space-y-1">
                        <label className="block font-bold text-[#404040]">Signature Line Label</label>
                        <input
                            type="text"
                            value={tpl.signatureLabel}
                            onChange={(e) => setTpl((p) => ({ ...p, signatureLabel: e.target.value }))}
                            placeholder="Authorized Signature / Stamp"
                            className="w-full h-9 px-3 rounded-xl border border-[#E7E2D8] text-xs font-medium focus:outline-none focus:border-[#CA8A04]"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block font-bold text-[#404040]">Footer Thank-You Note</label>
                        <textarea
                            rows={2}
                            value={tpl.footerNote}
                            onChange={(e) => setTpl((p) => ({ ...p, footerNote: e.target.value }))}
                            placeholder="Thank you for trusting Elite Dental Centre..."
                            className="w-full p-2.5 rounded-xl border border-[#E7E2D8] text-xs font-medium focus:outline-none focus:border-[#CA8A04] resize-none"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="block font-bold text-[#404040]">
                            Terms / Policy Line <span className="text-[#737373] font-normal">(optional)</span>
                        </label>
                        <input
                            type="text"
                            value={tpl.termsLine}
                            onChange={(e) => setTpl((p) => ({ ...p, termsLine: e.target.value }))}
                            placeholder="e.g. Fees once paid are non-refundable after procedure initiation."
                            className="w-full h-9 px-3 rounded-xl border border-[#E7E2D8] text-xs font-medium focus:outline-none focus:border-[#CA8A04]"
                        />
                    </div>

                    {/* Toggleable Sections */}
                    <div className="space-y-2">
                        <label className="block font-extrabold text-[#404040]">Visible Sections &amp; Columns</label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {TOGGLE_ITEMS.map(({ key, label }) => {
                                const checked = Boolean(tpl[key]);
                                return (
                                    <label
                                        key={key}
                                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition-colors ${
                                            checked
                                                ? "bg-[#FFFDF2] border-[#EADBC1] text-[#111111] font-bold"
                                                : "bg-[#FAFAF9]/70 border-[#E7E2D8] text-[#666666] font-medium"
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={(e) =>
                                                setTpl((prev) => ({ ...prev, [key]: e.target.checked }))
                                            }
                                            className="accent-[#CA8A04] cursor-pointer"
                                        />
                                        <span className="text-[11px] leading-tight">{label}</span>
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Right: Live Preview */}
                <div className="xl:col-span-6 rounded-2xl bg-[#F5F3EE] border border-[#E7E2D8] p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#666666] uppercase tracking-wider">
                        <span>Live Receipt Preview</span>
                        <span>Paper: {tpl.paperSize.replace("_", " ")}</span>
                    </div>
                    <ReceiptDocument ctx={sampleCtx} template={tpl} />
                </div>
            </div>
        </section>
    );
}
