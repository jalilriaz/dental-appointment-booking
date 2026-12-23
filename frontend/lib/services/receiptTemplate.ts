import { z } from "zod";

export type ReceiptThemePreset = "modern" | "ink-saver" | "thermal";
export type ReceiptPaperSize = "A5" | "A4" | "THERMAL_80MM";

export interface ReceiptTemplateConfig {
    preset: ReceiptThemePreset;
    paperSize: ReceiptPaperSize;
    headerTitle: string; // Optional override; empty = use Clinic Name from Settings
    headerSubtitle: string;
    showLogo: boolean;
    showAddress: boolean;
    showPhones: boolean;
    showPmdcReg: boolean;
    showPatientMrn: boolean;
    showPatientAgeGender: boolean;
    showPatientPhone: boolean;
    showDoctorName: boolean;
    showInvoiceNumber: boolean;
    showQuantityColumns: boolean;
    showAmountInWords: boolean;
    showPaymentBreakdown: boolean;
    showRecordedBy: boolean;
    showBalanceSummary: boolean;
    showSignatureLine: boolean;
    signatureLabel: string;
    footerNote: string;
    termsLine: string;
}

export const DEFAULT_RECEIPT_TEMPLATE: ReceiptTemplateConfig = {
    preset: "modern",
    paperSize: "A5",
    headerTitle: "",
    headerSubtitle: "Dental & Aesthetic Care · Clinical Payment Receipt",
    showLogo: true,
    showAddress: true,
    showPhones: true,
    showPmdcReg: true,
    showPatientMrn: true,
    showPatientAgeGender: true,
    showPatientPhone: true,
    showDoctorName: true,
    showInvoiceNumber: true,
    showQuantityColumns: true,
    showAmountInWords: true,
    showPaymentBreakdown: true,
    showRecordedBy: true,
    showBalanceSummary: true,
    showSignatureLine: true,
    signatureLabel: "Authorized Signature / Stamp",
    footerNote: "Thank you for trusting Elite Dental & Aesthetic Centre. Keep this receipt for clinical records.",
    termsLine: "",
};

export const receiptTemplateSchema = z.object({
    preset: z.enum(["modern", "ink-saver", "thermal"]).default("modern"),
    paperSize: z.enum(["A5", "A4", "THERMAL_80MM"]).default("A5"),
    headerTitle: z.string().trim().max(140).default(""),
    headerSubtitle: z.string().trim().max(180).default(""),
    showLogo: z.boolean().default(true),
    showAddress: z.boolean().default(true),
    showPhones: z.boolean().default(true),
    showPmdcReg: z.boolean().default(true),
    showPatientMrn: z.boolean().default(true),
    showPatientAgeGender: z.boolean().default(true),
    showPatientPhone: z.boolean().default(true),
    showDoctorName: z.boolean().default(true),
    showInvoiceNumber: z.boolean().default(true),
    showQuantityColumns: z.boolean().default(true),
    showAmountInWords: z.boolean().default(true),
    showPaymentBreakdown: z.boolean().default(true),
    showRecordedBy: z.boolean().default(true),
    showBalanceSummary: z.boolean().default(true),
    showSignatureLine: z.boolean().default(true),
    signatureLabel: z.string().trim().max(80).default("Authorized Signature / Stamp"),
    footerNote: z.string().trim().max(400).default(""),
    termsLine: z.string().trim().max(300).default(""),
});

export function mergeReceiptTemplate(raw: unknown): ReceiptTemplateConfig {
    if (!raw || typeof raw !== "object") return { ...DEFAULT_RECEIPT_TEMPLATE };
    const parsed = receiptTemplateSchema.safeParse({
        ...DEFAULT_RECEIPT_TEMPLATE,
        ...(raw as Record<string, unknown>),
    });
    return parsed.success ? parsed.data : { ...DEFAULT_RECEIPT_TEMPLATE };
}
