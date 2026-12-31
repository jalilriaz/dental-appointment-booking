"use client";

import React, { useState, useEffect } from "react";
import { format } from "date-fns";
import {
    CalendarMonthOutlined,
    AccessTimeOutlined,
    MedicalServicesOutlined,
    AutoAwesomeOutlined,
    AutorenewOutlined,
    CloseOutlined,
    CheckCircleOutlineOutlined,
    DescriptionOutlined,
    BadgeOutlined,
} from "@mui/icons-material";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { TimeSlotSelector } from "@/components/ui/time-slot-selector";
import { DoctorSelector } from "@/components/ui/doctor-selector";
import { fetchApi } from "@/lib/api-client";
import { toast } from "sonner";
import { formatPKR } from "@/lib/utils";

export interface PlanBookingContext {
    id: string;
    treatmentId: string;
    treatmentName: string;
    sessionNumber?: number;
    totalSessions?: number;
}

export interface ActiveOngoingPlanSummary {
    id: string;
    treatmentId: string;
    treatmentName: string;
    activeVisitsCount: number;
}

export interface SchedulePatientSessionDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    patient: {
        id: string;
        name: string;
        phone: string;
        patientCode?: number | null;
    };
    plan?: PlanBookingContext | null;
    defaultTreatmentId?: string;
    activeOngoingPlans?: ActiveOngoingPlanSummary[];
    availableTreatments?: Array<{
        id: string;
        name: string;
        price: number;
        durationMin: number;
    }>;
    /** Doctor self-scheduling mode: locks booking to the doctor's own schedule & scoped API */
    lockedDoctorId?: string;
    lockedDoctorName?: string;
    onSuccess?: () => void;
}

export default function SchedulePatientSessionDialog({
    open,
    onOpenChange,
    patient,
    plan,
    defaultTreatmentId,
    activeOngoingPlans = [],
    availableTreatments: initialTreatments,
    lockedDoctorId,
    lockedDoctorName,
    onSuccess,
}: SchedulePatientSessionDialogProps) {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    const isDoctorScoped = Boolean(lockedDoctorId);

    const [treatments, setTreatments] = useState(initialTreatments || []);
    const [selectedTreatmentId, setSelectedTreatmentId] = useState(plan?.treatmentId || "");
    const [doctorId, setDoctorId] = useState("any");
    const [date, setDate] = useState(todayStr);
    const [time, setTime] = useState("");
    const [durationMin, setDurationMin] = useState<number>(10);
    const [isEmergency, setIsEmergency] = useState(false);
    const [skipActivePlan, setSkipActivePlan] = useState(false);
    const [notes, setNotes] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Fetch active treatments if not provided
    useEffect(() => {
        if (!open) return;

        setSkipActivePlan(false);
        if (plan) {
            setSelectedTreatmentId(plan.treatmentId);
        } else if (defaultTreatmentId) {
            setSelectedTreatmentId(defaultTreatmentId);
        }

        if (!initialTreatments || initialTreatments.length === 0) {
            fetchApi("/api/treatments?scope=desk")
                .then((res) => res.json())
                .then((data) => {
                    if (data.treatments) {
                        setTreatments(data.treatments);
                        if (!plan && !defaultTreatmentId && data.treatments.length > 0 && !selectedTreatmentId) {
                            setSelectedTreatmentId(data.treatments[0].id);
                        }
                    }
                })
                .catch(() => {});
        } else if (!plan && !defaultTreatmentId && !selectedTreatmentId && initialTreatments.length > 0) {
            setSelectedTreatmentId(initialTreatments[0].id);
        }
    }, [open, plan, defaultTreatmentId, initialTreatments]);

    const activeTreatment = treatments.find((t) => t.id === selectedTreatmentId);
    const matchingOngoingPlan = !plan
        ? activeOngoingPlans.find((p) => p.treatmentId === selectedTreatmentId) || null
        : null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!date) {
            toast.error("Please pick an appointment date.");
            return;
        }

        if (new Date(date).getDay() === 0) {
            toast.error("Elite Dental Centre is closed on Sundays. Please select Monday through Saturday.");
            return;
        }

        if (!selectedTreatmentId) {
            toast.error("Please select a clinical procedure.");
            return;
        }

        if (!time) {
            toast.error("Please select an available time slot.");
            return;
        }

        try {
            setIsSubmitting(true);

            const endpoint = isDoctorScoped ? "/api/appointments/doctor-book" : "/api/admin/walk-in";
            const payload: any = isDoctorScoped
                ? {
                      patientId: patient.id,
                      treatmentId: selectedTreatmentId,
                      date,
                      time,
                      durationMin,
                      isEmergency,
                      notes: notes.trim() || undefined,
                  }
                : {
                      patientId: patient.id,
                      fullName: patient.name,
                      phone: patient.phone,
                      treatmentId: selectedTreatmentId,
                      doctorId: doctorId !== "any" ? doctorId : undefined,
                      date,
                      time,
                      durationMin,
                      isEmergency,
                      notes: notes.trim() || undefined,
                  };

            if (plan?.id) {
                payload.patientTreatmentId = plan.id;
            } else if (matchingOngoingPlan) {
                if (skipActivePlan) {
                    payload.skipActivePlan = true;
                } else {
                    payload.patientTreatmentId = matchingOngoingPlan.id;
                }
            }

            const res = await fetchApi(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Failed to schedule appointment.");
            }

            const successMsg = plan
                ? `Visit #${plan.sessionNumber || "Next"} for ${plan.treatmentName} scheduled!`
                : matchingOngoingPlan && !skipActivePlan
                  ? `Visit #${matchingOngoingPlan.activeVisitsCount + 1} linked to ongoing ${matchingOngoingPlan.treatmentName}!`
                  : `Appointment for ${patient.name} booked successfully!`;

            toast.success(successMsg);
            onOpenChange(false);
            onSuccess?.();

            // Reset form
            setTime("");
            setDurationMin(10);
            setIsEmergency(false);
            setDoctorId("any");
            setNotes("");
        } catch (err: any) {
            toast.error(err.message || "An error occurred while booking.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xl bg-white border border-[#E7E2D8] text-[#111111] shadow-2xl rounded-3xl p-0 overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <DialogHeader className="p-5 sm:p-6 border-b border-[#F0ECE3] bg-[#FAFAF9]/70 shrink-0 pr-14">
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-[#8A5E00] bg-[#FFFDF2] px-2.5 py-0.5 rounded-full border border-[#EADBC1]/90 inline-flex items-center gap-1">
                            <CalendarMonthOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                            {plan ? "Plan Session Scheduling" : "Clinical Appointment Booking"}
                        </span>
                        {patient.patientCode && (
                            <span className="text-[11px] font-mono font-bold text-[#666666]">
                                #{patient.patientCode}
                            </span>
                        )}
                    </div>
                    <DialogTitle className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
                        {plan ? `Schedule Next Session` : `Book Appointment`}
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#666666] font-medium">
                        Patient: <strong className="text-[#262626]">{patient.name}</strong> · {patient.phone}
                    </DialogDescription>
                </DialogHeader>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
                    {/* Active Plan Context Banner */}
                    {plan ? (
                        <div className="p-3.5 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1]/90 flex items-start justify-between gap-3 shadow-2xs">
                            <div className="flex items-start gap-2.5">
                                <div className="size-8 rounded-xl bg-[#0A0A0A] text-[#FFD700] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                                    <AutoAwesomeOutlined sx={{ fontSize: 16 }} />
                                </div>
                                <div>
                                    <p className="text-xs font-black text-[#111111]">
                                        {plan.treatmentName}
                                    </p>
                                    <p className="text-[11px] font-semibold text-[#8A5E00] mt-0.5">
                                        Scheduling Visit #{plan.sessionNumber || "Next"} · Open-ended ongoing case
                                    </p>
                                </div>
                            </div>
                            <span className="text-[10px] font-extrabold uppercase bg-white/80 text-[#8A5E00] border border-[#EADBC1] px-2 py-0.5 rounded-full shrink-0">
                                Linked Visit
                            </span>
                        </div>
                    ) : (
                        /* Regular Procedure Selector + Active Ongoing Case Auto-Link Banner (3A) */
                        <div className="space-y-2.5">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-extrabold text-[#404040] flex items-center gap-1.5">
                                    <MedicalServicesOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                    <span>Clinical Procedure / Treatment *</span>
                                </Label>
                                <Select
                                    value={selectedTreatmentId}
                                    onValueChange={(val) => {
                                        setSelectedTreatmentId(val);
                                        setSkipActivePlan(false);
                                        setTime("");
                                    }}
                                >
                                    <SelectTrigger className="w-full h-11 bg-[#FAFAF9]/90 border-[#E7E2D8] rounded-xl text-xs sm:text-sm font-semibold">
                                        <SelectValue placeholder="Select dental procedure..." />
                                    </SelectTrigger>
                                    <SelectContent className="max-h-64 bg-white border-[#E7E2D8] shadow-xl rounded-xl">
                                        {treatments.map((t) => (
                                            <SelectItem key={t.id} value={t.id} className="text-xs sm:text-sm font-medium">
                                                {t.name} — {formatPKR(t.price)} ({t.durationMin} min)
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {matchingOngoingPlan && (
                                <div className="p-3 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1] space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-extrabold text-[#111111] flex items-center gap-1.5">
                                            <AutoAwesomeOutlined sx={{ fontSize: 15 }} className="text-[#8A5E00]" />
                                            <span>
                                                {skipActivePlan
                                                    ? `Starting New Separate ${matchingOngoingPlan.treatmentName} Case`
                                                    : `Attaching as Visit #${matchingOngoingPlan.activeVisitsCount + 1} of Ongoing Case`}
                                            </span>
                                        </p>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#8A5E00] border border-[#EADBC1] shrink-0">
                                            {skipActivePlan ? "New Fee Applies" : "Rs. 0 Extra Package Fee"}
                                        </span>
                                    </div>
                                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[#404040] cursor-pointer pt-1 border-t border-[#EADBC1]/60">
                                        <input
                                            type="checkbox"
                                            checked={skipActivePlan}
                                            onChange={(e) => setSkipActivePlan(e.target.checked)}
                                            className="rounded border-[#D6D0C4] text-[#8A5E00] focus:ring-[#CA8A04]/20 size-3.5 cursor-pointer"
                                        />
                                        <span>Start as a separate new treatment case (e.g. different tooth)</span>
                                    </label>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Date Picker */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-extrabold text-[#404040] flex items-center gap-1.5">
                                <CalendarMonthOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                <span>Appointment Date *</span>
                            </Label>
                            <span className="text-[10px] font-semibold text-[#737373]">
                                Closed Sundays
                            </span>
                        </div>
                        <DatePicker
                            value={date}
                            onChange={(val) => {
                                setDate(val);
                                setTime("");
                            }}
                            min={todayStr}
                            disabledDays={(d) => d.getDay() === 0}
                            placeholder="Select appointment date"
                        />
                    </div>

                    {/* Available Time Slots */}
                    <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-extrabold text-[#404040] flex items-center gap-1.5">
                                <AccessTimeOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                <span>Operatory Time Slot *</span>
                            </Label>
                            <span className="text-[10px] font-bold text-[#8A5E00] bg-[#FFFDF2] px-2 py-0.5 rounded border border-[#EADBC1]">
                                12:00 PM – 8:00 PM
                            </span>
                        </div>
                        {isDoctorScoped ? (
                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] text-xs">
                                <span className="font-bold text-[#8A5E00]">
                                    Scheduling under your schedule{lockedDoctorName ? ` (${lockedDoctorName})` : ""}
                                </span>
                                <span className="text-[10px] font-extrabold uppercase text-[#8A5E00] bg-white px-2 py-0.5 rounded-full border border-[#EADBC1]">
                                    Own Calendar
                                </span>
                            </div>
                        ) : (
                            <DoctorSelector
                                value={doctorId}
                                onChange={(val) => {
                                    setDoctorId(val);
                                    setTime("");
                                }}
                            />
                        )}
                        <TimeSlotSelector
                            date={date}
                            treatmentId={selectedTreatmentId}
                            doctorId={lockedDoctorId || doctorId}
                            value={time}
                            onChange={setTime}
                            allowCustomSlot
                            durationMin={durationMin}
                            onDurationChange={setDurationMin}
                            isEmergency={isEmergency}
                            onEmergencyChange={setIsEmergency}
                        />
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5 pt-1">
                        <Label className="text-xs font-extrabold text-[#404040] flex items-center gap-1.5">
                            <DescriptionOutlined sx={{ fontSize: 14 }} className="text-[#666666]" />
                            <span>Clinical / Receptionist Notes (Optional)</span>
                        </Label>
                        <Input
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder={plan ? `e.g. Visit #${plan.sessionNumber || "Next"} healing check / crown trial` : "e.g. Patient prefers morning slot, routine follow-up"}
                            className="h-10 bg-[#FAFAF9] border-[#E7E2D8] text-xs sm:text-sm rounded-xl font-medium"
                        />
                    </div>

                    {/* Footer Actions */}
                    <DialogFooter className="pt-4 border-t border-[#F0ECE3] flex flex-row items-center justify-end gap-2.5">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={isSubmitting}
                            className="rounded-xl border-[#E7E2D8] text-xs font-bold h-10 px-4 cursor-pointer"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={isSubmitting || !date || !time || !selectedTreatmentId}
                            className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] rounded-xl text-xs font-bold h-10 px-5 shadow-xs transition-all active:scale-[0.98] cursor-pointer flex items-center gap-1.5"
                        >
                            {isSubmitting ? (
                                <>
                                    <AutorenewOutlined sx={{ fontSize: 16 }} className="animate-spin" />
                                    <span>Scheduling...</span>
                                </>
                            ) : (
                                <>
                                    <CheckCircleOutlineOutlined sx={{ fontSize: 16 }} />
                                    <span>Confirm &amp; Schedule Visit</span>
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
