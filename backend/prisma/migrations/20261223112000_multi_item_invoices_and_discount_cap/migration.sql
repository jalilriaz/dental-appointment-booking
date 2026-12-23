-- Phase B: Multi-item Invoicing (Invoice & InvoiceItem), Payment.invoiceId, and Staff discount cap

ALTER TABLE "SystemSettings"
  ADD COLUMN IF NOT EXISTS "staffMaxDiscountPercent" INTEGER NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS "Invoice" (
  "id" TEXT NOT NULL,
  "invoiceNumber" SERIAL NOT NULL,
  "patientId" TEXT NOT NULL,
  "appointmentId" TEXT,
  "subTotal" INTEGER NOT NULL,
  "itemDiscount" INTEGER NOT NULL DEFAULT 0,
  "extraDiscount" INTEGER NOT NULL DEFAULT 0,
  "discount" INTEGER NOT NULL DEFAULT 0,
  "grandTotal" INTEGER NOT NULL,
  "paidAmount" INTEGER NOT NULL DEFAULT 0,
  "dueAmount" INTEGER NOT NULL DEFAULT 0,
  "advanceAmount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'UNPAID',
  "notes" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Invoice_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Invoice_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Invoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");
CREATE INDEX IF NOT EXISTS "Invoice_patientId_createdAt_idx" ON "Invoice"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "Invoice_appointmentId_idx" ON "Invoice"("appointmentId");
CREATE INDEX IF NOT EXISTS "Invoice_status_idx" ON "Invoice"("status");

-- Start sequential Invoice # at 100001 for clean clinic numbering
SELECT setval(
  pg_get_serial_sequence('"Invoice"', 'invoiceNumber'),
  GREATEST(100000, COALESCE((SELECT MAX("invoiceNumber") FROM "Invoice"), 0)),
  true
);

CREATE TABLE IF NOT EXISTS "InvoiceItem" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "treatmentId" TEXT,
  "description" TEXT NOT NULL,
  "detail" TEXT,
  "rate" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "discountValue" INTEGER NOT NULL DEFAULT 0,
  "discountType" TEXT NOT NULL DEFAULT 'AMOUNT',
  "discountAmount" INTEGER NOT NULL DEFAULT 0,
  "amount" INTEGER NOT NULL,
  "performedByDoctorId" TEXT,
  "doctorSharePercent" INTEGER,
  "doctorShareAmount" INTEGER,
  "clinicShareAmount" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InvoiceItem_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "Treatment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "InvoiceItem_performedByDoctorId_fkey" FOREIGN KEY ("performedByDoctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "InvoiceItem_invoiceId_idx" ON "InvoiceItem"("invoiceId");
CREATE INDEX IF NOT EXISTS "InvoiceItem_performedByDoctorId_idx" ON "InvoiceItem"("performedByDoctorId");

ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "invoiceId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Payment_invoiceId_fkey') THEN
    ALTER TABLE "Payment"
      ADD CONSTRAINT "Payment_invoiceId_fkey"
      FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Payment_invoiceId_idx" ON "Payment"("invoiceId");

