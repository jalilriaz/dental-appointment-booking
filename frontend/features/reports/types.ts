import type { getProfitReport, getAgingReport } from "@/lib/data/financeReports";
import type { getAppointmentReport, getRetentionReport } from "@/lib/data/clinicalReports";
import type { PaginatedResult } from "@/lib/data/pagination";

export type ProfitReportData = Awaited<ReturnType<typeof getProfitReport>>;
export type AgingReportData = Awaited<ReturnType<typeof getAgingReport>>;
export type AppointmentReportData = Awaited<ReturnType<typeof getAppointmentReport>>;
export type RetentionReportData = Awaited<ReturnType<typeof getRetentionReport>>;

export type ProfitPaymentItem = ProfitReportData["recentPayments"][number];
export type ProfitLabOrderItem = ProfitReportData["labOrders"][number];
export type ProfitExpenseItem = ProfitReportData["recentExpenses"][number];
export type DoctorBreakdownItem = ProfitReportData["doctorBreakdown"][number];
export type AppointmentRowItem = AppointmentReportData["appointments"][number];
export type AgingRowItem = AgingReportData["rows"][number];
export type RetentionOverdueItem = RetentionReportData["overdueRecall"][number];

export type { PaginatedResult };

export interface ReportsBundle {
    profit: ProfitReportData;
    aging: AgingReportData;
    appointments: AppointmentReportData;
    retention: RetentionReportData;
}

export type ReportTabKey = "profit" | "aging" | "appointments" | "retention";
