"use client";
import { fetchApi } from "@/lib/api-client";

import { useState } from "react";
import { toast } from "sonner";
import { checkoutAppointment } from "@/app/actions/billing";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  CheckCircleOutlineOutlined,
  CancelOutlined,
  PersonOffOutlined,
  AccessTimeOutlined,
  PhoneOutlined,
  MedicalServicesOutlined,
  WarningAmberOutlined,
  HistoryOutlined,
  WhatsApp,
  ReceiptLongOutlined,
} from "@mui/icons-material";
import PatientHistoryDialog from "@/components/shared/PatientHistoryDialog";
import CheckoutDialog from "@/components/shared/CheckoutDialog";
import SendPrecautionsModal from "@/components/shared/SendPrecautionsModal";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import ReceiptDialog from "@/components/admin/ReceiptDialog";
import { buildAppointmentReceiptData } from "@/lib/receipt";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { formatPKR, formatTime, statusConfig, statusColors } from "@/lib/utils";

interface TodayAppointment {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  amountPaid?: number;
  price?: number;
  paymentMethod?: string;
  guestName?: string | null;
  guestPhone?: string | null;
  sessionNumber?: number | null;
  sessionLabel?: string | null;
  patient: {
    id?: string;
    name: string | null;
    phone: string | null;
    patientCode?: number | null;
    gender?: string | null;
    dateOfBirth?: string | null;
    medicalAlerts?: string | null;
  } | null;
  doctor?: {
    id?: string;
    name?: string | null;
    role?: string;
    operatory?: string;
  } | null;
  treatment: {
    name: string;
    durationMin: number;
    price: number;
    isMultiSession?: boolean;
    defaultSessions?: number;
  };
  patientTreatment?: {
    id: string;
    totalCost: number;
    totalSessions: number;
    clinicalStatus: string;
    financialStatus: string;
    payments?: { date?: string; method?: string; amount: number }[];
  } | null;
  discount?: number;
}

export default function TodayAppointments({
  initialAppointments = [],
  title = "Today's Patient Schedule",
}: {
  initialAppointments?: TodayAppointment[];
  title?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [checkoutApt, setCheckoutApt] = useState<TodayAppointment | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [amountValue, setAmountValue] = useState("");
  const [confirmAction, setConfirmAction] = useState<{ id: string; status: string; label: string } | null>(null);
  const [historyPatientId, setHistoryPatientId] = useState<string | null>(null);
  const [precautionsApt, setPrecautionsApt] = useState<TodayAppointment | null>(null);
  const [receiptApt, setReceiptApt] = useState<TodayAppointment | null>(null);

  // Poll for updates every 30 seconds
  const { data: appointments = initialAppointments, refetch } = useQuery({
    queryKey: ["today-appointments"],
    queryFn: async () => {
      const res = await fetchApi("/api/appointments/today", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch today's appointments");
      const json = await res.json();
      return json.appointments as TodayAppointment[];
    },
    initialData: initialAppointments,
    refetchInterval: 30000,
  });

  async function updateStatus(
    id: string,
    status: string,
    amountPaid?: number,
    price?: number,
    discount?: number,
    options?: any
  ) {
    setLoadingId(id);
    try {
      if (status === "COMPLETED") {
        const result = await checkoutAppointment({
          appointmentId: id,
          amountCollected: amountPaid ?? 0,
          billedPrice: price,
          discount: discount,
          notes: options?.notes,
          paymentMethod: options?.paymentMethod,
          packageCost: options?.packageCost,
          totalSessions: options?.totalSessions,
          nextSessionDate: options?.nextSessionDate,
          nextSessionTime: options?.nextSessionTime,
          nextSessionLabel: options?.nextSessionLabel,
          caseOutcome: options?.caseOutcome,
        });

        if (!result.success) {
          const msg = result.error || "Failed to process checkout";
          setCheckoutError(msg);
          toast.error("Checkout Failed", { description: msg });
          return false;
        }
        setCheckoutApt(null);
        setCheckoutError(null);

        toast.success(result.message || "Checked Out", {
          description: `Payment of Rs. ${(amountPaid ?? 0).toLocaleString()} recorded.`,
        });

        const targetApt = options?.sourceApt as TodayAppointment | undefined;
        if (targetApt) {
          const collected = amountPaid ?? 0;
          const updatedPlan = targetApt.patientTreatment
            ? {
              ...targetApt.patientTreatment,
              payments: [
                ...(targetApt.patientTreatment.payments || []),
                ...(collected > 0
                  ? [
                    {
                      date: new Date().toISOString(),
                      method: options?.paymentMethod || "CASH",
                      amount: collected,
                    },
                  ]
                  : []),
              ],
            }
            : options?.packageCost
              ? {
                id: "new-plan",
                totalCost: options.packageCost,
                totalSessions: options.totalSessions ?? 1,
                clinicalStatus: "IN_PROGRESS",
                financialStatus: collected >= options.packageCost ? "FULLY_PAID" : "PARTIAL",
                payments:
                  collected > 0
                    ? [
                      {
                        date: new Date().toISOString(),
                        method: options?.paymentMethod || "CASH",
                        amount: collected,
                      },
                    ]
                    : [],
              }
              : null;

          setReceiptApt({
            ...targetApt,
            status: "COMPLETED",
            amountPaid: collected,
            price: price ?? targetApt.price ?? targetApt.treatment.price,
            discount: discount ?? 0,
            paymentMethod: options?.paymentMethod || "CASH",
            patientTreatment: updatedPlan,
          });
        }
      } else {
        const res = await fetchApi(`/api/appointments/${id}/status`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });

        if (!res.ok) {
          const data = await res.json();
          toast.error("Update Failed", { description: data.error });
          return;
        }
      }

      refetch();
      queryClient.invalidateQueries({ queryKey: ["staff-reception-dashboard"] });
      router.refresh();
    } catch {
      toast.error("Update Failed", { description: "Something went wrong. Please try again." });
    } finally {
      setLoadingId(null);
    }
  }

  const scheduled = appointments.filter((a: TodayAppointment) => a.status === "SCHEDULED");
  const completed = appointments.filter((a: TodayAppointment) => a.status === "COMPLETED");
  const other = appointments.filter(
    (a: TodayAppointment) => !["SCHEDULED", "COMPLETED"].includes(a.status)
  );

  const realizedRevenue = completed.reduce((sum: number, a: TodayAppointment) => sum + (a.amountPaid ?? 0), 0);

  return (
    <>
      <div className="rounded-2xl overflow-hidden border border-[#E7E2D8] shadow-xs bg-white">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E2D8] bg-white">
          <div>
            <h2 className="text-lg font-extrabold text-[#111111] tracking-tight flex items-center gap-2">
              <MedicalServicesOutlined sx={{ fontSize: 20, color: "#CA8A04" }} />
              <span>{title}</span>
            </h2>
            <p className="text-xs text-[#666666] mt-0.5 font-medium">
              {scheduled.length} waiting · {completed.length} checked out · {other.length} other
              {realizedRevenue > 0 && (
                <span className="ml-2 text-[#8A5E00] font-bold">
                  — {formatPKR(realizedRevenue)} collected today
                </span>
              )}
            </p>
          </div>
        </div>

        {appointments.length === 0 ? (
          <div className="px-6 py-12 text-center bg-white">
            <AccessTimeOutlined sx={{ fontSize: 36, color: "#cbd5e1" }} className="mx-auto mb-3" />
            <p className="font-bold text-[#404040]">No appointments today</p>
            <p className="text-sm text-[#666666] mt-1">All clear for now!</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0ECE3] bg-white">
            {appointments.map((apt: TodayAppointment) => {
              const time = new Date(apt.startTime);
              const isLoading = loadingId === apt.id;
              const conf = statusConfig[apt.status] || statusConfig.SCHEDULED;
              const isPast = time < new Date();
              const displayPrice = apt.price !== undefined && apt.price !== null ? apt.price : apt.treatment.price;

              return (
                <div
                  key={apt.id}
                  className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 transition-all ${apt.status === "COMPLETED" ? "bg-emerald-50/40" : "hover:bg-[#FAFAF9]"
                    }`}
                >
                  {/* Time */}
                  <div className="w-16 shrink-0 text-center hidden sm:block">
                    <p className="text-sm font-extrabold text-[#111111]">
                      {formatTime(time)}
                    </p>
                    <p className="text-[10px] text-[#666666] font-medium">{apt.endTime ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000)) : apt.treatment.durationMin} min</p>
                  </div>

                  {/* Divider */}
                  <div
                    className={`hidden sm:block w-1 h-12 rounded-full shrink-0 ${apt.status === "COMPLETED"
                      ? "bg-emerald-500"
                      : apt.status === "CANCELLED"
                        ? "bg-rose-400"
                        : apt.status === "Not_Visited"
                          ? "bg-amber-400"
                          : isPast
                            ? "bg-amber-500"
                            : "bg-[#0A0A0A]"
                      }`}
                  />

                  {/* Mobile time badge */}
                  <div className="flex items-center gap-2 sm:hidden">
                    <span className="text-xs font-bold text-[#262626] bg-[#F5F3EE] px-2 py-1 rounded">
                      {formatTime(time)}
                    </span>
                    <span className="text-[10px] text-[#666666] font-medium">{apt.endTime ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000)) : apt.treatment.durationMin} min</span>
                  </div>

                  {/* Patient + Treatment */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-[#111111] truncate flex items-center gap-2">
                        {apt.guestName || apt.patient?.name || "Unknown Patient"}
                        {(apt.patient as any)?.noShowCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200"
                            title={`${(apt.patient as any)?.noShowCount} previous missed appointments`}
                          >
                            <WarningAmberOutlined sx={{ fontSize: 12 }} />
                            {(apt.patient as any)?.noShowCount} Missed
                          </span>
                        )}
                      </p>
                      <MedicalAlertBanner variant="badge" alerts={apt.patient?.medicalAlerts} />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs text-[#525252] truncate">
                        {apt.treatment.name}
                      </p>
                      {(apt as any).sessionLabel && (
                        <span className="bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] px-1.5 py-0.5 rounded text-[10px] font-semibold">
                          {(apt as any).sessionLabel}
                        </span>
                      )}
                      <span className="text-xs text-[#525252] font-medium">· {formatPKR(displayPrice)}</span>
                    </div>
                    {apt.patient?.phone && (
                      <p className="text-xs text-[#525252] flex items-center gap-1 mt-0.5">
                        <PhoneOutlined sx={{ fontSize: 12, color: "#CA8A04" }} /> {apt.patient.phone}
                      </p>
                    )}
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${statusColors[apt.status] || "bg-[#F5F3EE] text-[#404040]"
                      }`}
                  >
                    {conf.label}
                  </span>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => apt.patient?.id && setHistoryPatientId(apt.patient.id)}
                      className="h-8 w-8 p-0 text-[#404040] border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] active:scale-95 transition-all cursor-pointer"
                      title="Patient History"
                    >
                      <HistoryOutlined sx={{ fontSize: 16 }} />
                    </Button>
                    {isLoading ? (
                      <div className="size-4 rounded-full border-2 border-[#FFD700]/25 border-t-[#CA8A04] animate-spin shrink-0" />
                    ) : apt.status === "SCHEDULED" ? (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setCheckoutApt(apt);
                            setAmountValue("");
                          }}
                          className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] h-8 text-xs gap-1 shadow-xs active:scale-95 transition-all border-0 cursor-pointer"
                        >
                          <CheckCircleOutlineOutlined sx={{ fontSize: 15 }} />
                          Check Out
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirmAction({ id: apt.id, status: "Not_Visited", label: "Missed" })}
                          className="h-8 text-xs gap-1 text-amber-700 border-amber-200 bg-amber-50/50 hover:bg-amber-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <PersonOffOutlined sx={{ fontSize: 15 }} />
                          Missed
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setConfirmAction({ id: apt.id, status: "CANCELLED", label: "Cancel" })}
                          className="h-8 text-xs gap-1 text-rose-600 border-rose-200 bg-rose-50/50 hover:bg-rose-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <CancelOutlined sx={{ fontSize: 15 }} />
                        </Button>
                      </>
                    ) : apt.status === "COMPLETED" ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setReceiptApt(apt)}
                          className="h-8 text-xs gap-1 text-[#8A5E00] border-[#EADBC1] bg-[#FFFDF2] hover:bg-[#FEF3C7] active:scale-95 transition-all cursor-pointer"
                          title="View & Print Receipt"
                        >
                          <ReceiptLongOutlined sx={{ fontSize: 15, color: "#CA8A04" }} />
                          Receipt
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPrecautionsApt(apt)}
                          className="h-8 text-xs gap-1 text-emerald-800 border-emerald-200 bg-emerald-50 hover:bg-emerald-100 active:scale-95 transition-all cursor-pointer"
                          title="Send Care Precautions to WhatsApp"
                        >
                          <WhatsApp sx={{ fontSize: 15, color: "#059669" }} />
                          Precautions
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog
        open={!!confirmAction}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
      >
        <AlertDialogContent className="bg-white border-[#E7E2D8] text-[#111111] shadow-2xl rounded-2xl">
          <AlertDialogHeader>
            <div className="mx-auto size-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mb-2">
              <WarningAmberOutlined sx={{ fontSize: 24, color: "#e11d48" }} />
            </div>
            <AlertDialogTitle className="text-center font-extrabold text-[#111111]">
              {confirmAction?.status === "CANCELLED" ? "Cancel Appointment" : "Mark as Missed"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-[#525252]">
              {confirmAction?.status === "CANCELLED"
                ? "Are you sure you want to cancel this appointment? The patient will need to book again."
                : "Mark this appointment as Missed? This helps track attendance patterns."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-3">
            <AlertDialogCancel className="cursor-pointer">Go Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmAction) {
                  updateStatus(confirmAction.id, confirmAction.status);
                  setConfirmAction(null);
                }
              }}
              className={
                confirmAction?.status === "CANCELLED"
                  ? "bg-rose-600 hover:bg-rose-700 text-white border-0 cursor-pointer"
                  : "bg-amber-600 hover:bg-amber-700 text-white border-0 cursor-pointer"
              }
            >
              {confirmAction?.status === "CANCELLED" ? "Yes, Cancel It" : "Confirm Missed"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CheckoutDialog
        apt={checkoutApt}
        amountValue={amountValue}
        setAmountValue={setAmountValue}
        editablePrice={true}
        submitting={Boolean(loadingId)}
        error={checkoutError}
        onClose={() => {
          setCheckoutApt(null);
          setCheckoutError(null);
        }}
        onConfirm={async (amount, price, discount, options) => {
          if (checkoutApt) {
            const targetApt = checkoutApt;
            setCheckoutError(null);
            await updateStatus(targetApt.id, "COMPLETED", amount, price, discount, {
              ...options,
              sourceApt: targetApt,
            });
          }
        }}
      />

      <ReceiptDialog
        open={!!receiptApt}
        onOpenChange={(open) => {
          if (!open) setReceiptApt(null);
        }}
        data={receiptApt ? buildAppointmentReceiptData(receiptApt) : null}
      />

      <PatientHistoryDialog
        patientId={historyPatientId}
        open={!!historyPatientId}
        onOpenChange={(open) => {
          if (!open) setHistoryPatientId(null);
        }}
      />

      <SendPrecautionsModal
        appointmentId={precautionsApt?.id || null}
        patientName={precautionsApt?.guestName || precautionsApt?.patient?.name || undefined}
        patientPhone={precautionsApt?.guestPhone || precautionsApt?.patient?.phone}
        treatmentName={precautionsApt?.treatment?.name}
        isOpen={!!precautionsApt}
        onClose={() => setPrecautionsApt(null)}
      />
    </>
  );
}
