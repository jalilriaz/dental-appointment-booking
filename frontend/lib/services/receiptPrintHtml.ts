import { formatDate, formatPKR, numberToWordsPKR } from "@/lib/utils";
import { getPaymentMethodLabel } from "@/lib/constants/payment-methods";
import type { ReceiptTemplateConfig } from "./receiptTemplate";

export interface ReceiptLineItem {
    description: string;
    detail?: string | null;
    rate: number;
    quantity: number;
    discount?: number;
    amount: number;
    performedBy?: string | null;
}

export interface ReceiptPaymentItem {
    id?: string;
    date: string;
    method?: string;
    type?: "PAYMENT" | "REFUND" | string;
    amount: number;
    notes?: string | null;
}

export interface NormalizedReceiptContext {
    clinicName: string;
    clinicAddress: string;
    clinicPhones: string;
    pmdcReg: string;
    invoiceNumber: string;
    mrNumber: string;
    patientName: string;
    patientPhone?: string;
    patientAgeGender?: string;
    doctorName: string;
    recordedBy: string;
    dateLabel: string;
    items: ReceiptLineItem[];
    subTotal: number;
    discount: number;
    grandTotal: number;
    paidAmount: number;
    dueAmount: number;
    advanceAmount: number;
    payments: ReceiptPaymentItem[];
    invoiceNote?: string | null;
    amountInWords: string;
}

function escapeHtml(val: string): string {
    return val
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function buildReceiptPrintHtml(
    ctx: NormalizedReceiptContext,
    tpl: ReceiptTemplateConfig,
    origin: string
): string {
    const isThermal = tpl.preset === "thermal" || tpl.paperSize === "THERMAL_80MM";
    const isInkSaver = tpl.preset === "ink-saver";

    const pageSizeCss =
        tpl.paperSize === "THERMAL_80MM"
            ? "80mm auto"
            : tpl.paperSize === "A4"
              ? "A4 portrait"
              : "A5 portrait";

    const maxWidth =
        tpl.paperSize === "THERMAL_80MM"
            ? "76mm"
            : tpl.paperSize === "A4"
              ? "740px"
              : "540px";

    const accent = isInkSaver || isThermal ? "#0f172a" : "#0d9488";
    const accentSoft = isInkSaver || isThermal ? "#ffffff" : "#f0fdfa";
    const accentBorder = isInkSaver || isThermal ? "#334155" : "#99f6e4";
    const headerTitle = tpl.headerTitle.trim() || ctx.clinicName;
    const footerText = tpl.footerNote.trim();

    const itemsRowsHtml = ctx.items
        .map((item) => {
            const descCell = `
                <div style="font-weight:700;color:#0f172a;">${escapeHtml(item.description)}</div>
                ${item.detail ? `<div style="font-size:10px;color:#64748b;margin-top:2px;">${escapeHtml(item.detail)}</div>` : ""}
                ${item.performedBy && tpl.showDoctorName ? `<div style="font-size:10px;color:#475569;margin-top:1px;">By: ${escapeHtml(item.performedBy)}</div>` : ""}
            `;
            if (!tpl.showQuantityColumns) {
                return `
                    <tr>
                        <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${descCell}</td>
                        <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;white-space:nowrap;vertical-align:top;">${formatPKR(item.amount)}</td>
                    </tr>
                `;
            }
            return `
                <tr>
                    <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${descCell}</td>
                    <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap;vertical-align:top;">${item.rate.toLocaleString("en-PK")}</td>
                    <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:center;white-space:nowrap;vertical-align:top;">${item.quantity}</td>
                    <td style="padding:8px 6px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;white-space:nowrap;vertical-align:top;">${item.amount.toLocaleString("en-PK")}</td>
                </tr>
            `;
        })
        .join("");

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

    const paymentsLedgerHtml =
        tpl.showPaymentBreakdown && ctx.payments.length > 1
            ? `
            <div style="margin-top:10px;padding-top:8px;border-top:1px dashed #cbd5e1;">
                <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#475569;margin-bottom:4px;">Payment Split / History</div>
                ${ctx.payments
                    .map((p) => {
                        const isRef = p.type === "REFUND";
                        return `
                        <div style="display:flex;justify-content:space-between;font-size:10.5px;padding:2px 0;color:${isRef ? "#b91c1c" : "#334155"};">
                            <span>${escapeHtml(formatDate(p.date, "short"))} · ${escapeHtml(getPaymentMethodLabel(p.method))}${isRef ? " (Refund)" : ""}</span>
                            <strong>${isRef ? "- " : ""}${formatPKR(p.amount)}</strong>
                        </div>`;
                    })
                    .join("")}
            </div>`
            : "";

    const statusBadge =
        ctx.dueAmount <= 0 && ctx.paidAmount > 0
            ? "PAID"
            : ctx.paidAmount > 0
              ? "PARTIALLY PAID"
              : "UNPAID";

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt - ${escapeHtml(ctx.patientName)} (${escapeHtml(ctx.invoiceNumber)})</title>
<style>
  @page { size: ${pageSizeCss}; margin: ${isThermal ? "4mm" : "10mm"}; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    color: #0f172a;
    background: #ffffff;
    width: 100%;
    max-width: ${maxWidth};
    margin: 0 auto;
    padding: ${isThermal ? "6px" : "16px"};
    font-size: ${isThermal ? "10.5px" : "12px"};
    line-height: 1.45;
  }
  .header {
    text-align: center;
    padding-bottom: 12px;
    margin-bottom: 12px;
    border-bottom: ${isThermal ? "1px dashed #0f172a" : `2px solid ${accent}`};
  }
  .logo {
    width: ${isThermal ? "36px" : "46px"};
    height: ${isThermal ? "36px" : "46px"};
    object-fit: contain;
    margin: 0 auto 6px;
    display: block;
    ${isInkSaver || isThermal ? "filter: grayscale(100%);" : ""}
  }
  .clinic-name {
    font-size: ${isThermal ? "14px" : "18px"};
    font-weight: 900;
    letter-spacing: 0.3px;
    color: #0f172a;
  }
  .clinic-sub {
    font-size: ${isThermal ? "10px" : "11px"};
    font-weight: 600;
    color: ${accent};
    margin-top: 2px;
  }
  .clinic-meta {
    font-size: ${isThermal ? "9.5px" : "10.5px"};
    color: #475569;
    margin-top: 4px;
  }
  .meta-grid {
    display: ${isThermal ? "block" : "flex"};
    justify-content: space-between;
    gap: 12px;
    padding: ${isThermal ? "6px 0" : "10px 12px"};
    border: ${isThermal ? "none" : "1px solid #e2e8f0"};
    border-bottom: ${isThermal ? "1px dashed #64748b" : "1px solid #e2e8f0"};
    border-radius: ${isThermal ? "0" : "8px"};
    background: ${isInkSaver || isThermal ? "#ffffff" : "#f8fafc"};
    margin-bottom: 12px;
    font-size: ${isThermal ? "10px" : "11px"};
  }
  .meta-col p { margin-bottom: 3px; }
  .meta-label { color: #64748b; font-weight: 600; }
  .meta-val { color: #0f172a; font-weight: 700; }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;
    font-size: ${isThermal ? "10px" : "11.5px"};
  }
  thead th {
    padding: 7px 6px;
    text-align: left;
    font-size: 10px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: ${isInkSaver || isThermal ? "#0f172a" : "#0f172a"};
    background: ${accentSoft};
    border-top: 1px solid ${accentBorder};
    border-bottom: 1.5px solid ${accent};
  }
  .summary-grid {
    display: ${isThermal ? "block" : "flex"};
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding-top: 8px;
    border-top: 1px solid #cbd5e1;
  }
  .summary-left {
    flex: 1;
    font-size: ${isThermal ? "10px" : "11px"};
  }
  .summary-right {
    width: ${isThermal ? "100%" : "220px"};
    margin-top: ${isThermal ? "10px" : "0"};
  }
  .tot-row {
    display: flex;
    justify-content: space-between;
    padding: 3px 0;
    font-size: ${isThermal ? "10.5px" : "11.5px"};
  }
  .tot-grand {
    border-top: 1.5px solid #0f172a;
    border-bottom: 1.5px solid #0f172a;
    margin: 4px 0;
    padding: 5px 0;
    font-weight: 900;
    font-size: ${isThermal ? "12px" : "13px"};
  }
  .status-pill {
    display: inline-block;
    margin-top: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 9.5px;
    font-weight: 800;
    letter-spacing: 0.5px;
    border: 1px solid ${accent};
    color: ${accent};
    background: ${accentSoft};
  }
  .signature-wrap {
    margin-top: ${isThermal ? "18px" : "34px"};
    display: flex;
    justify-content: flex-end;
  }
  .signature-box {
    width: 180px;
    text-align: center;
    border-top: 1px solid #475569;
    padding-top: 5px;
    font-size: 10px;
    font-weight: 700;
    color: #475569;
  }
  .footer {
    margin-top: 16px;
    padding-top: 10px;
    border-top: 1px dashed #cbd5e1;
    text-align: center;
    font-size: 10px;
    color: #64748b;
  }
  .terms {
    margin-top: 4px;
    font-size: 9.5px;
    color: #64748b;
    font-style: italic;
  }
</style>
</head>
<body>
  <div class="header">
    ${tpl.showLogo ? `<img src="${origin}/logo-transparent.png" class="logo" alt="Clinic Logo" onerror="this.style.display='none'" />` : ""}
    <div class="clinic-name">${escapeHtml(headerTitle)}</div>
    ${tpl.headerSubtitle ? `<div class="clinic-sub">${escapeHtml(tpl.headerSubtitle)}</div>` : ""}
    ${tpl.showAddress ? `<div class="clinic-meta">${escapeHtml(ctx.clinicAddress)}</div>` : ""}
    ${tpl.showPhones ? `<div class="clinic-meta">Phone: ${escapeHtml(ctx.clinicPhones)}</div>` : ""}
    ${tpl.showPmdcReg && ctx.pmdcReg && ctx.pmdcReg !== "-" ? `<div class="clinic-meta">PMDC Reg #: <strong>${escapeHtml(ctx.pmdcReg)}</strong></div>` : ""}
  </div>

  <div class="meta-grid">
    <div class="meta-col">
      <p><span class="meta-label">Patient:</span> <span class="meta-val">${escapeHtml(ctx.patientName)}</span></p>
      ${tpl.showPatientMrn ? `<p><span class="meta-label">MR#:</span> <span class="meta-val">${escapeHtml(ctx.mrNumber)}</span></p>` : ""}
      ${tpl.showPatientPhone && ctx.patientPhone ? `<p><span class="meta-label">Phone:</span> <span class="meta-val">${escapeHtml(ctx.patientPhone)}</span></p>` : ""}
      ${tpl.showPatientAgeGender && ctx.patientAgeGender ? `<p><span class="meta-label">Age / Gender:</span> <span class="meta-val">${escapeHtml(ctx.patientAgeGender)}</span></p>` : ""}
    </div>
    <div class="meta-col" style="text-align:${isThermal ? "left" : "right"};">
      <p><span class="meta-label">Date:</span> <span class="meta-val">${escapeHtml(ctx.dateLabel)}</span></p>
      ${tpl.showInvoiceNumber ? `<p><span class="meta-label">Invoice #:</span> <span class="meta-val">${escapeHtml(ctx.invoiceNumber)}</span></p>` : ""}
      ${tpl.showDoctorName ? `<p><span class="meta-label">Doctor:</span> <span class="meta-val">${escapeHtml(ctx.doctorName)}</span></p>` : ""}
      <div><span class="status-pill">${statusBadge}</span></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Description</th>
        ${
            tpl.showQuantityColumns
                ? `<th style="text-align:right;">Rate (Rs.)</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Amount</th>`
                : `<th style="text-align:right;">Amount</th>`
        }
      </tr>
    </thead>
    <tbody>
      ${itemsRowsHtml}
    </tbody>
  </table>

  <div class="summary-grid">
    <div class="summary-left">
      ${
          tpl.showAmountInWords
              ? `<p style="margin-bottom:6px;"><span class="meta-label">Amount in Words:</span><br /><strong style="color:#0f172a;">${escapeHtml(ctx.amountInWords)}</strong></p>`
              : ""
      }
      ${
          tpl.showPaymentBreakdown
              ? `<p style="margin-bottom:4px;"><span class="meta-label">Payment Mode:</span> <span class="meta-val">${escapeHtml(paymentModesText)}</span></p>`
              : ""
      }
      ${
          tpl.showRecordedBy
              ? `<p style="margin-bottom:4px;"><span class="meta-label">Recorded By:</span> <span class="meta-val">${escapeHtml(ctx.recordedBy)}</span></p>`
              : ""
      }
      ${
          ctx.invoiceNote
              ? `<p style="margin-top:6px;font-size:10.5px;color:#475569;"><span class="meta-label">Note:</span> ${escapeHtml(ctx.invoiceNote)}</p>`
              : ""
      }
      ${paymentsLedgerHtml}
    </div>

    <div class="summary-right">
      <div class="tot-row"><span>Sub-Total</span><span>${formatPKR(ctx.subTotal)}</span></div>
      ${ctx.discount > 0 ? `<div class="tot-row"><span>Discount</span><span>− ${formatPKR(ctx.discount)}</span></div>` : ""}
      <div class="tot-row tot-grand"><span>Grand Total</span><span>${formatPKR(ctx.grandTotal)}</span></div>
      <div class="tot-row" style="font-weight:800;color:${accent};"><span>Paid Amount</span><span>${formatPKR(ctx.paidAmount)}</span></div>
      ${
          tpl.showBalanceSummary && ctx.dueAmount > 0
              ? `<div class="tot-row" style="font-weight:800;color:#b91c1c;"><span>Balance Due</span><span>${formatPKR(ctx.dueAmount)}</span></div>`
              : ""
      }
      ${
          tpl.showBalanceSummary && ctx.advanceAmount > 0
              ? `<div class="tot-row" style="font-weight:800;color:#0f766e;"><span>Advance Credit</span><span>${formatPKR(ctx.advanceAmount)}</span></div>`
              : ""
      }
    </div>
  </div>

  ${
      tpl.showSignatureLine
          ? `<div class="signature-wrap"><div class="signature-box">${escapeHtml(tpl.signatureLabel || "Authorized Signature")}</div></div>`
          : ""
  }

  ${
      footerText || tpl.termsLine
          ? `<div class="footer">${footerText ? `<div>${escapeHtml(footerText)}</div>` : ""}${tpl.termsLine ? `<div class="terms">${escapeHtml(tpl.termsLine)}</div>` : ""}</div>`
          : ""
  }
</body>
</html>`;
}

export function computeAmountInWords(amount: number): string {
    return numberToWordsPKR(amount);
}
