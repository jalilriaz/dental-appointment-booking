import { formatDate, formatTime } from "@/lib/utils";
import type { ReceiptData } from "@/components/admin/ReceiptDialog";

export interface InvoiceItemRecord {
    id: string;
    treatmentId?: string | null;
    description: string;
    detail?: string | null;
    rate: number;
    quantity: number;
    discountValue: number;
    discountType: string;
    discountAmount: number;
    amount: number;
    performedByDoctorId?: string | null;
    performedByDoctor?: { id: string; name: string } | null;
}

export interface InvoicePaymentRecord {
    id: string;
    amount: number;
    method: string;
    type: string;
    date: string;
    notes?: string | null;
}

export interface InvoiceRecord {
    id: string;
    invoiceNumber: number;
    patientId: string;
    appointmentId?: string | null;
    subTotal: number;
    itemDiscount: number;
    extraDiscount: number;
    discount: number;
    grandTotal: number;
    paidAmount: number;
    dueAmount: number;
    advanceAmount: number;
    status: "UNPAID" | "PARTIAL" | "PAID" | string;
    notes?: string | null;
    createdAt: string;
    patient: {
        id: string;
        name: string;
        phone?: string | null;
        patientCode?: number | null;
        gender?: string | null;
        dateOfBirth?: string | null;
    };
    createdBy?: { id: string; name: string } | null;
    items: InvoiceItemRecord[];
    payments: InvoicePaymentRecord[];
}

export function buildInvoiceReceiptData(invoice: InvoiceRecord): ReceiptData {
    const primaryDoctor =
        invoice.items.find((i) => i.performedByDoctor?.name)?.performedByDoctor?.name || undefined;

    const ageStr = invoice.patient.dateOfBirth
        ? `${Math.max(0, new Date().getFullYear() - new Date(invoice.patient.dateOfBirth).getFullYear())} Y`
        : undefined;

    return {
        invoiceNumber: String(invoice.invoiceNumber),
        receiptNumber: String(invoice.invoiceNumber),
        patientId: invoice.patient.id,
        patientName: invoice.patient.name || "Patient",
        patientPhone: invoice.patient.phone || undefined,
        patientCode: invoice.patient.patientCode,
        patientAge: ageStr,
        patientGender: invoice.patient.gender || undefined,
        doctorName: primaryDoctor,
        recordedBy: invoice.createdBy?.name || primaryDoctor || "Clinic Desk",
        treatmentName:
            invoice.items.length === 1
                ? invoice.items[0].description
                : `${invoice.items[0]?.description || "Dental Services"} (+${invoice.items.length - 1} more)`,
        appointmentDate: formatDate(invoice.createdAt, "medium"),
        appointmentTime: formatTime(invoice.createdAt),
        treatmentPrice: invoice.subTotal,
        discount: invoice.discount,
        amountPaid: invoice.paidAmount,
        totalPaid: invoice.paidAmount,
        dueAmount: invoice.dueAmount,
        remainingBalance: invoice.dueAmount,
        advanceAmount: invoice.advanceAmount,
        paymentMethod: invoice.payments[0]?.method || "CASH",
        invoiceNote: invoice.notes || null,
        items: invoice.items.map((item) => ({
            description: item.description,
            detail: item.detail || undefined,
            rate: item.rate,
            quantity: item.quantity,
            discount: item.discountAmount,
            amount: item.amount,
            performedBy: item.performedByDoctor?.name || undefined,
        })),
        payments: invoice.payments.map((p) => ({
            id: p.id,
            date: p.date,
            method: p.method,
            type: p.type,
            amount: p.amount,
            notes: p.notes || undefined,
        })),
    };
}

