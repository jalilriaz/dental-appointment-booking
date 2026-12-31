"use client";

import { useState, useEffect, useMemo } from "react";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import { fetchApi } from "@/lib/api-client";

import type { TimeSlot } from "@/lib/types";
export type { TimeSlot };

const DURATION_PRESETS = [10, 20, 30, 45, 60];

function format12Hour(hhmm: string): string {
    if (!/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
    const [h, m] = hhmm.split(":").map(Number);
    const period = h >= 12 ? "PM" : "AM";
    const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${displayH}:${m.toString().padStart(2, "0")} ${period}`;
}

function addMinutesToTime(hhmm: string, durationMin: number): string {
    if (!/^\d{2}:\d{2}$/.test(hhmm)) return "";
    const [h, m] = hhmm.split(":").map(Number);
    const total = (h * 60 + m + durationMin) % (24 * 60);
    const endH = Math.floor(total / 60);
    const endM = total % 60;
    return format12Hour(`${endH.toString().padStart(2, "0")}:${endM.toString().padStart(2, "0")}`);
}

interface TimeSlotSelectorProps {
    date: string;
    treatmentId: string;
    doctorId?: string;
    excludeAppointmentId?: string;
    value: string;
    onChange: (val: string) => void;
    onSlotSelect?: (slot: TimeSlot) => void;
    /** Staff/Admin only: enables custom slot duration, custom start time, and emergency squeeze-in */
    allowCustomSlot?: boolean;
    durationMin?: number;
    onDurationChange?: (minutes: number) => void;
    isEmergency?: boolean;
    onEmergencyChange?: (val: boolean) => void;
}

export function TimeSlotSelector({
    date,
    treatmentId,
    doctorId,
    excludeAppointmentId,
    value,
    onChange,
    onSlotSelect,
    allowCustomSlot = false,
    durationMin,
    onDurationChange,
    isEmergency = false,
    onEmergencyChange,
}: TimeSlotSelectorProps) {
    const [slots, setSlots] = useState<TimeSlot[]>([]);
    const [clinicDefaultMin, setClinicDefaultMin] = useState<number>(10);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [timeMode, setTimeMode] = useState<"grid" | "custom">("grid");
    const [customDurationOpen, setCustomDurationOpen] = useState(false);
    const [customDurationDraft, setCustomDurationDraft] = useState<string>(
        String(durationMin || 10)
    );

    const activeDuration = durationMin && durationMin >= 5 ? durationMin : clinicDefaultMin;

    useEffect(() => {
        if (durationMin && durationMin >= 5) {
            setCustomDurationDraft(String(durationMin));
            if (!DURATION_PRESETS.includes(durationMin)) {
                setCustomDurationOpen(true);
            }
        }
    }, [durationMin]);

    useEffect(() => {
        let mounted = true;

        async function fetchSlots() {
            if (!date || (!treatmentId && !excludeAppointmentId)) {
                setSlots([]);
                return;
            }

            setIsLoading(true);
            setError(null);

            try {
                const searchParams = new URLSearchParams({ date });
                if (treatmentId) searchParams.set("treatmentId", treatmentId);
                if (doctorId && doctorId !== "any") {
                    searchParams.set("doctorId", doctorId);
                }
                if (excludeAppointmentId) {
                    searchParams.set("excludeAppointmentId", excludeAppointmentId);
                }
                if (allowCustomSlot && durationMin && durationMin >= 5 && durationMin <= 240) {
                    searchParams.set("durationMin", String(durationMin));
                }

                const response = await fetchApi(`/api/appointments/availability?${searchParams.toString()}`);
                if (!response.ok) {
                    throw new Error("Failed to fetch available time slots");
                }

                const data = await response.json();
                if (mounted) {
                    if (typeof data.slotDurationMin === "number" && data.slotDurationMin >= 5) {
                        setClinicDefaultMin(data.slotDurationMin);
                    }
                    if (data.dayOff) {
                        setError(data.reason || "Clinic is closed on this day.");
                        setSlots([]);
                    } else {
                        setSlots(data.slots || []);
                    }
                }
            } catch (err: any) {
                if (mounted) {
                    setError(err.message || "An error occurred fetching slots");
                    setSlots([]);
                }
            } finally {
                if (mounted) {
                    setIsLoading(false);
                }
            }
        }

        fetchSlots();

        return () => {
            mounted = false;
        };
    }, [date, treatmentId, doctorId, excludeAppointmentId, allowCustomSlot, durationMin]);

    const selectedSummary = useMemo(() => {
        if (!value || !/^\d{2}:\d{2}$/.test(value)) return null;
        return {
            start: format12Hour(value),
            end: addMinutesToTime(value, activeDuration),
            duration: activeDuration,
        };
    }, [value, activeDuration]);

    const handleDurationPreset = (mins: number) => {
        setCustomDurationOpen(false);
        setCustomDurationDraft(String(mins));
        onDurationChange?.(mins);
        if (timeMode === "grid") {
            onChange("");
        }
    };

    const handleCustomDurationInput = (raw: string) => {
        setCustomDurationDraft(raw);
        const parsed = parseInt(raw, 10);
        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 240) {
            onDurationChange?.(parsed);
            if (timeMode === "grid") {
                onChange("");
            }
        }
    };

    if (!date) {
        return (
            <div className="flex items-center gap-2 p-3 text-sm text-[#666666] bg-[#FAFAF9] border border-[#E7E2D8] rounded-xl italic">
                <AccessTimeOutlinedIcon className="size-4 text-[#737373]" />
                Please select a date first
            </div>
        );
    }

    if (!treatmentId && !excludeAppointmentId) {
        return (
            <div className="flex items-center gap-2 p-3 text-sm text-[#666666] bg-[#FAFAF9] border border-[#E7E2D8] rounded-xl italic">
                <AccessTimeOutlinedIcon className="size-4 text-[#737373]" />
                Please select a treatment first
            </div>
        );
    }

    return (
        <div className="space-y-2.5">
            {allowCustomSlot && (
                <div className="rounded-xl border border-[#E7E2D8] bg-[#FAFAF9] p-3 space-y-2.5">
                    {/* Duration selector */}
                    {onDurationChange && (
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-[#404040] flex items-center gap-1">
                                    <TuneOutlinedIcon sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                    Slot Duration
                                </span>
                                <span className="text-[10px] font-semibold text-[#666666]">
                                    Blocks doctor for {activeDuration} min
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {DURATION_PRESETS.map((mins) => {
                                    const isActive = !customDurationOpen && activeDuration === mins;
                                    return (
                                        <button
                                            key={mins}
                                            type="button"
                                            onClick={() => handleDurationPreset(mins)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                                isActive
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#CA8A04] shadow-2xs"
                                                    : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04] hover:text-[#111111]"
                                            }`}
                                        >
                                            {mins}m{mins === clinicDefaultMin ? " (Default)" : ""}
                                        </button>
                                    );
                                })}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCustomDurationOpen(true);
                                        setCustomDurationDraft(String(activeDuration));
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                        customDurationOpen
                                            ? "bg-[#0A0A0A] text-[#FFD700] border-[#CA8A04] shadow-2xs"
                                            : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04] hover:text-[#111111]"
                                    }`}
                                >
                                    Custom
                                </button>
                                {customDurationOpen && (
                                    <div className="inline-flex items-center gap-1 ml-1">
                                        <input
                                            type="number"
                                            min={5}
                                            max={240}
                                            step={5}
                                            value={customDurationDraft}
                                            onChange={(e) => handleCustomDurationInput(e.target.value)}
                                            className="w-16 h-7 px-2 rounded-lg border border-[#EADBC1] bg-white text-xs font-bold text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#CA8A04]/20"
                                            aria-label="Custom slot duration in minutes"
                                        />
                                        <span className="text-[11px] font-semibold text-[#666666]">min</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Grid vs Custom start time mode toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E7E2D8]/70">
                        <div className="inline-flex rounded-lg bg-white border border-[#E7E2D8] p-0.5">
                            <button
                                type="button"
                                onClick={() => setTimeMode("grid")}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                    timeMode === "grid"
                                        ? "bg-[#0A0A0A] text-[#FFD700]"
                                        : "text-[#525252] hover:text-[#111111]"
                                }`}
                            >
                                {clinicDefaultMin}-Min Grid Slots
                            </button>
                            <button
                                type="button"
                                onClick={() => setTimeMode("custom")}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                    timeMode === "custom"
                                        ? "bg-[#0A0A0A] text-[#FFD700]"
                                        : "text-[#525252] hover:text-[#111111]"
                                }`}
                            >
                                Custom Start Time
                            </button>
                        </div>

                        {onEmergencyChange && (
                            <label
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                                    isEmergency
                                        ? "bg-rose-50 border-rose-300 text-rose-800"
                                        : "bg-white border-[#E7E2D8] text-[#525252] hover:border-rose-200 hover:text-rose-700"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={isEmergency}
                                    onChange={(e) => onEmergencyChange(e.target.checked)}
                                    className="accent-rose-600 cursor-pointer"
                                />
                                <WarningAmberOutlinedIcon sx={{ fontSize: 13 }} className={isEmergency ? "text-rose-600" : "text-[#737373]"} />
                                <span>Emergency Override</span>
                            </label>
                        )}
                    </div>

                    {isEmergency && (
                        <p className="text-[11px] font-medium text-rose-700 bg-rose-50/90 border border-rose-200 rounded-lg px-2.5 py-1.5">
                            Emergency Override active: allows squeezing into occupied slots or outside normal shift/break hours for this doctor.
                        </p>
                    )}
                </div>
            )}

            {/* Custom Start Time Picker (Staff/Admin only) */}
            {allowCustomSlot && timeMode === "custom" ? (
                <div className="p-3.5 rounded-xl border border-[#EADBC1] bg-[#FFFDF2] space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                        <label className="text-xs font-bold text-[#404040] shrink-0">
                            Exact Start Time:
                        </label>
                        <input
                            type="time"
                            value={value}
                            onChange={(e) => onChange(e.target.value)}
                            className="h-9 px-3 rounded-lg border border-[#D6D0C4] bg-white text-sm font-bold text-[#111111] focus:outline-none focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20"
                        />
                        <span className="text-[11px] text-[#666666] font-medium">
                            {isEmergency
                                ? "Any time allowed (Emergency Override)"
                                : "Validated against doctor schedule & overlaps"}
                        </span>
                    </div>
                </div>
            ) : isLoading ? (
                <div className="flex items-center justify-center p-8 bg-[#FAFAF9] border border-[#E7E2D8] rounded-xl">
                    <AutorenewOutlinedIcon className="size-6 text-[#8A5E00] animate-spin" />
                </div>
            ) : error ? (
                <div className="flex items-center gap-2 p-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl font-medium">
                    <ErrorOutlineOutlinedIcon className="size-4 shrink-0 text-amber-600" />
                    {error}
                </div>
            ) : slots.length === 0 ? (
                <div className="flex items-center justify-center p-6 text-sm text-[#666666] bg-[#FAFAF9] border border-[#E7E2D8] rounded-xl font-medium">
                    No slots available on this date for a {activeDuration}-min visit.
                </div>
            ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[220px] overflow-y-auto pr-2 custom-scrollbar">
                    {slots.map((slot) => {
                        const isSelected = value === slot.value;
                        const canOverride = allowCustomSlot && isEmergency;
                        const isDisabled = !slot.available && !canOverride;
                        const isBusyOverride = !slot.available && canOverride;

                        return (
                            <button
                                key={slot.value}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => {
                                    onChange(slot.value);
                                    if (onSlotSelect) onSlotSelect(slot);
                                }}
                                className={`relative px-2.5 py-2 text-xs font-semibold rounded-lg border transition-all duration-150 overflow-hidden group
                                    ${isDisabled
                                        ? "bg-[#F5F3EE] border-[#E7E2D8] text-[#737373] cursor-not-allowed opacity-60 line-through"
                                        : isSelected
                                            ? isBusyOverride
                                                ? "bg-rose-600 border-rose-600 text-white shadow-md shadow-rose-600/20 scale-[0.98] cursor-pointer"
                                                : "bg-[#0A0A0A] border-[#CA8A04] text-white shadow-md shadow-black/15 scale-[0.98] cursor-pointer"
                                            : isBusyOverride
                                                ? "bg-rose-50/70 border-rose-200 text-rose-800 hover:bg-rose-100 hover:border-rose-400 cursor-pointer"
                                                : "bg-white border-[#E7E2D8] text-[#404040] hover:bg-[#FFFDF2] hover:border-[#CA8A04] hover:text-[#111111] cursor-pointer shadow-2xs"
                                    }
                                `}
                            >
                                <div className="flex flex-col items-center gap-0.5 relative z-10">
                                    <span>{slot.label}</span>
                                    {isSelected ? (
                                        <span className="text-[9px] text-white/90 font-medium">
                                            {isBusyOverride ? "Override" : "Selected"}
                                        </span>
                                    ) : isBusyOverride ? (
                                        <span className="text-[9px] text-rose-600 font-bold">Busy · Squeeze</span>
                                    ) : null}
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Selected Slot Window Summary (Staff/Admin custom slot clarity) */}
            {allowCustomSlot && selectedSummary && (
                <div
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-semibold ${
                        isEmergency
                            ? "bg-rose-50 border-rose-200 text-rose-900"
                            : "bg-[#FFFDF2] border-[#EADBC1] text-[#8A5E00]"
                    }`}
                >
                    <span>
                        Scheduled window: <strong>{selectedSummary.start} – {selectedSummary.end}</strong> ({selectedSummary.duration} min)
                    </span>
                    {isEmergency && (
                        <span className="text-[10px] font-extrabold uppercase bg-rose-600 text-white px-2 py-0.5 rounded-full">
                            Emergency
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
