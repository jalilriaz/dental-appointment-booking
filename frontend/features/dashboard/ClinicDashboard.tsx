"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import PersonAddAlt1Outlined from "@mui/icons-material/PersonAddAlt1Outlined";
import { ConfirmDialog, PageHeader } from "@/components/admin/shared";
import CheckoutDialog from "@/components/shared/CheckoutDialog";
import ReceiptDialog from "@/components/admin/ReceiptDialog";
import RescheduleDialog from "@/components/appointments/RescheduleDialog";
import ExtendVisitDialog from "@/components/appointments/ExtendVisitDialog";
import UnifiedBookingModal from "@/components/staff/UnifiedBookingModal";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";
import { formatKarachiDate, getKarachiGreeting } from "@/lib/format";
import DashboardKpiStrip from "./DashboardKpiStrip";
import DashboardTrendChart from "./DashboardTrendChart";
import CurrentPatientsCard from "./CurrentPatientsCard";
import UpcomingScheduleCard from "./UpcomingScheduleCard";
import StatusBreakdownCard from "./StatusBreakdownCard";
import PopularTreatmentsCard from "./PopularTreatmentsCard";
import { useDashboardActions } from "./useDashboardActions";
import type { ClinicDashboardData } from "./types";

export default function ClinicDashboard({ data }: { data: ClinicDashboardData }) {
    const router = useRouter();
    const [bookModalOpen, setBookModalOpen] = useState(false);
    const [bookMode, setBookMode] = useState<"existing" | "new">("existing");
    const actions = useDashboardActions();

    const { role, clinic } = data;
    const isAdmin = role === "ADMIN";
    const walkInHref = isAdmin ? "/admin/walk-in" : "/staff/book";
    const greetingTitle = isAdmin
        ? `${getKarachiGreeting()}, ${clinic.doctor.name}`
        : `${getKarachiGreeting()}, Reception`;

    return (
        <div className="space-y-6 w-full min-w-0">
            <LiveAppointmentsSync />
            <PageHeader
                title={greetingTitle}
                subtitle={`${formatKarachiDate(new Date(), "long")} · ${clinic.clinicName}`}
                badge={
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        Shift {clinic.workDayStart} – {clinic.workDayEnd}
                    </span>
                }
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {isAdmin ? (
                            <Link
                                href={walkInHref}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FFFDF2] text-[#111111] text-xs font-semibold border border-[#EADBC1] transition-colors"
                            >
                                <PersonAddAlt1Outlined sx={{ fontSize: 16 }} className="text-[#8A5E00]" />
                                <span>New walk-in patient</span>
                            </Link>
                        ) : (
                            <button
                                type="button"
                                onClick={() => { setBookMode("new"); setBookModalOpen(true); }}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FFFDF2] text-[#111111] text-xs font-semibold border border-[#EADBC1] transition-colors cursor-pointer"
                            >
                                <PersonAddAlt1Outlined sx={{ fontSize: 16 }} className="text-[#8A5E00]" />
                                <span>New walk-in patient</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => { setBookMode("existing"); setBookModalOpen(true); }}
                            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0A0A0A] hover:bg-black text-[#FFD700] border border-[#FFD700]/45 text-xs font-semibold transition-colors cursor-pointer"
                        >
                            <CalendarMonthOutlined sx={{ fontSize: 16 }} />
                            <span>New appointment</span>
                        </button>
                    </div>
                }
            />

            <DashboardKpiStrip role={role} kpis={data.kpis} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 space-y-6 min-w-0">
                    <DashboardTrendChart role={role} chartData={data.chartData} />
                    <CurrentPatientsCard
                        role={role}
                        appointments={data.queueAppointments}
                        busyId={actions.busyId}
                        onStatusChange={actions.handleStatusChange}
                        onCheckout={actions.openCheckout}
                        onReschedule={actions.openReschedule}
                        onExtend={actions.setExtendApt}
                        onRequestCancel={actions.setCancelTarget}
                        onAddPatientClick={() => { setBookMode("new"); setBookModalOpen(true); }}
                    />
                </div>
                <div className="lg:col-span-4 space-y-6 min-w-0">
                    <UpcomingScheduleCard appointments={data.upcomingAppointments} />
                    <StatusBreakdownCard distribution={data.statusDistribution} />
                </div>
            </div>

            <PopularTreatmentsCard items={data.popularTreatments} showRevenue={isAdmin} />

            <CheckoutDialog
                apt={actions.checkoutApt}
                onClose={() => actions.setCheckoutApt(null)}
                onConfirm={actions.confirmCheckout}
                submitting={actions.submittingCheckout}
                amountValue={actions.checkoutAmount}
                setAmountValue={actions.setCheckoutAmount}
            />
            <ReceiptDialog
                open={!!actions.receipt}
                onOpenChange={(open) => !open && actions.setReceipt(null)}
                data={actions.receipt}
                autoPrint
            />
            {actions.extendApt && (
                <ExtendVisitDialog
                    visit={{
                        id: actions.extendApt.id,
                        startTime: actions.extendApt.startTime,
                        endTime: actions.extendApt.endTime,
                        patientName: actions.extendApt.patient?.name || "Patient",
                        treatmentName: actions.extendApt.treatment.name,
                    }}
                    onClose={() => actions.setExtendApt(null)}
                    onSaved={() => { actions.setExtendApt(null); router.refresh(); }}
                />
            )}
            {actions.rescheduleApt && (
                <RescheduleDialog
                    appointment={actions.rescheduleApt}
                    open={!!actions.rescheduleApt}
                    onOpenChange={(open) => !open && actions.setRescheduleApt(null)}
                    onSuccess={() => { actions.setRescheduleApt(null); router.refresh(); }}
                />
            )}
            <ConfirmDialog
                open={!!actions.cancelTarget}
                onOpenChange={(open) => !open && actions.setCancelTarget(null)}
                title="Cancel appointment"
                description={`Cancel ${actions.cancelTarget?.patient?.name || "this patient"}'s ${actions.cancelTarget?.treatment.name || ""} visit?`}
                confirmLabel="Cancel appointment"
                loading={Boolean(actions.cancelTarget && actions.busyId === actions.cancelTarget.id)}
                onConfirm={() =>
                    actions.cancelTarget && actions.handleStatusChange(actions.cancelTarget.id, "CANCELLED")
                }
            />
            <UnifiedBookingModal
                open={bookModalOpen}
                onOpenChange={(next) => {
                    setBookModalOpen(next);
                    if (!next) router.refresh();
                }}
            />
        </div>
    );
}
