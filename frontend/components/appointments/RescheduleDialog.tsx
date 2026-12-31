"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { DoctorSelector } from "@/components/ui/doctor-selector";
import { TimeSlotSelector } from "@/components/ui/time-slot-selector";
import { PremiumLoader } from "@/components/ui/premium-loader";
import { fetchApi } from "@/lib/api-client";
import { formatDate, formatTime } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import type { Appointment } from "@/lib/types";

interface RescheduleDialogProps {
    appointment: Appointment;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
}

function getBookedDurationMin(apt: Appointment): number {
    if (apt.startTime && apt.endTime) {
        const diff = Math.round(
            (new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000
        );
        if (Number.isFinite(diff) && diff >= 5 && diff <= 240) return diff;
    }
    return apt.treatment?.durationMin || 10;
}

export default function RescheduleDialog({
    appointment,
    open,
    onOpenChange,
    onSuccess,
}: RescheduleDialogProps) {
    const initialDuration = useMemo(() => getBookedDurationMin(appointment), [appointment]);

    const [selectedDate, setSelectedDate] = useState("");
    const [selectedTime, setSelectedTime] = useState("");
    const [selectedDoctorId, setSelectedDoctorId] = useState(appointment.doctor?.id || "any");
    const [durationMin, setDurationMin] = useState<number>(initialDuration);
    const [isEmergency, setIsEmergency] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const today = new Date().toISOString().split("T")[0];
    const maxDate = new Date();
    maxDate.setDate(maxDate.getDate() + 90);
    const maxDateStr = maxDate.toISOString().split("T")[0];

    // Reset state when dialog opens
    useEffect(() => {
        if (open) {
            setSelectedDate("");
            setSelectedTime("");
            setSelectedDoctorId(appointment.doctor?.id || "any");
            setDurationMin(getBookedDurationMin(appointment));
            setIsEmergency(false);
            setError("");
        }
    }, [open, appointment]);

    function handleDateChange(value: string) {
        if (!value) {
            setSelectedDate("");
            setSelectedTime("");
            return;
        }
        const [y, m, d] = value.split("-").map(Number);
        const date = new Date(y, m - 1, d);
        if (date.getDay() === 0) {
            toast.warning("Clinic Closed", { description: "Sunday is a clinic off day. Please select another date." });
            setSelectedDate("");
            return;
        }
        setSelectedDate(value);
        setSelectedTime("");
    }

    async function handleReschedule() {
        if (!selectedDate || !selectedTime) return;
        setSubmitting(true);
        setError("");
        try {
            const res = await fetchApi(`/api/appointments/${appointment.id}/reschedule`, {
                method: "PATCH",
                body: JSON.stringify({
                    date: selectedDate,
                    time: selectedTime,
                    durationMin,
                    isEmergency,
                    ...(selectedDoctorId && selectedDoctorId !== "any" ? { doctorId: selectedDoctorId } : {}),
                }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                toast.success("Appointment Rescheduled", { description: "The appointment has been moved to the new date and time." });
                onOpenChange(false);
                onSuccess();
            } else {
                setError(data.error || "Failed to reschedule appointment");
            }
        } catch {
            setError("Something went wrong. Please try again.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white border-[#E7E2D8] text-[#111111] shadow-2xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-[#111111]">
                        <RefreshOutlinedIcon className="size-5 text-[#8A5E00]" />
                        Reschedule Appointment
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4">
                    {/* Current appointment info */}
                    <div className="bg-[#FAFAF9] border border-[#E7E2D8] rounded-lg p-4">
                        <p className="text-xs text-[#666666] uppercase tracking-wide mb-2 font-semibold">Current Appointment</p>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                            <div><span className="text-[#666666]">Patient:</span> <span className="font-semibold text-[#111111]">{appointment.guestName || appointment.patient?.name || "Unknown"}</span></div>
                            <div><span className="text-[#666666]">Treatment:</span> <span className="font-semibold text-[#111111]">{appointment.treatment.name}</span></div>
                            <div>
                                <span className="text-[#666666]">Date:</span>{" "}
                                <span className="font-semibold text-[#111111]">
                                    {formatDate(appointment.startTime, "short")}
                                </span>
                            </div>
                            <div>
                                <span className="text-[#666666]">Time:</span>{" "}
                                <span className="font-semibold text-[#111111]">
                                    {formatTime(appointment.startTime)} ({initialDuration} min)
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Attending Doctor (optional reassignment during reschedule) */}
                    <DoctorSelector
                        value={selectedDoctorId}
                        onChange={(val) => {
                            setSelectedDoctorId(val);
                            setSelectedTime("");
                        }}
                        label="Attending Doctor"
                        anyLabel="Keep Current / Any Available"
                    />

                    {/* New date picker */}
                    <div>
                        <Label className="text-sm font-semibold text-[#404040] mb-2 block">
                            <CalendarTodayOutlinedIcon className="size-4 inline mr-1 text-[#8A5E00]" />
                            Select New Date
                        </Label>
                        <DatePicker
                            value={selectedDate}
                            onChange={(val) => handleDateChange(val)}
                            min={today}
                            max={maxDateStr}
                            placeholder="Pick a new date"
                            disabledDays={(date) => date.getDay() === 0}
                        />
                    </div>

                    {/* Time slots & custom duration/time */}
                    {selectedDate && (
                        <div className="space-y-2">
                            <Label className="text-sm font-semibold text-[#404040] block">
                                <AccessTimeOutlinedIcon className="size-4 inline mr-1 text-[#8A5E00]" />
                                Select New Time &amp; Duration
                            </Label>
                            <TimeSlotSelector
                                date={selectedDate}
                                treatmentId={appointment.treatment?.id || ""}
                                doctorId={selectedDoctorId}
                                excludeAppointmentId={appointment.id}
                                value={selectedTime}
                                onChange={setSelectedTime}
                                allowCustomSlot
                                durationMin={durationMin}
                                onDurationChange={setDurationMin}
                                isEmergency={isEmergency}
                                onEmergencyChange={setIsEmergency}
                            />
                        </div>
                    )}

                    {/* Error */}
                    {error && (
                        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                            {error}
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="outline" onClick={() => onOpenChange(false)} className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE]">
                            Cancel
                        </Button>
                        <Button
                            onClick={handleReschedule}
                            disabled={!selectedDate || !selectedTime || submitting}
                            className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold border-0"
                        >
                            {submitting ? (
                                <><AutorenewOutlinedIcon className="mr-2 size-4 animate-spin" /> Rescheduling...</>
                            ) : (
                                <><RefreshOutlinedIcon className="mr-2 size-4" /> Confirm Reschedule</>
                            )}
                        </Button>
                    </div>
                </div>
            </DialogContent>
            {submitting && <PremiumLoader text="Rescheduling Appointment..." />}
        </Dialog>
    );
}
