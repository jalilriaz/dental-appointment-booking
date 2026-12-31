import type { Prisma } from "@/src/generated/client";

// Every debt is counted exactly once: by its plan, else by its invoice, else by the visit itself.

/** Completed visits billed by neither a plan nor an invoice. */
export const standaloneVisitDue = {
    status: "COMPLETED",
    patientTreatmentId: null,
    invoices: { none: {} },
} satisfies Prisma.AppointmentWhereInput;

/** Unpaid invoices that no plan carries yet (nothing has been paid against them). */
export const invoiceOnlyDue = {
    dueAmount: { gt: 0 },
    payments: { none: {} },
    OR: [{ appointmentId: null }, { appointment: { patientTreatmentId: null } }],
} satisfies Prisma.InvoiceWhereInput;
