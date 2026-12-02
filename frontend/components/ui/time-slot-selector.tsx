import { useState, useEffect } from "react";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { fetchApi } from "@/lib/api-client";

import type { TimeSlot } from "@/lib/types";
export type { TimeSlot };

interface TimeSlotSelectorProps {
    date: string;
    treatmentId: string;
    doctorId?: string;
    value: string;
    onChange: (val: string) => void;
    onSlotSelect?: (slot: TimeSlot) => void;
}

export function TimeSlotSelector({ date, treatmentId, doctorId, value, onChange, onSlotSelect }: TimeSlotSelectorProps) {
    const [slots, setSlots] = useState<TimeSlot[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [disabledHint, setDisabledHint] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        let mounted = true;

        async function fetchSlots() {
            if (!date || !treatmentId) {
                setSlots([]);
                return;
            }

            setIsLoading(true);
            setError(null);

            try {
                const searchParams = new URLSearchParams({
                    date,
                    treatmentId,
                    ...(doctorId ? { doctorId } : {}),
                });

                const response = await fetchApi(`/api/appointments/availability?${searchParams.toString()}`);
                if (!response.ok) {
                    throw new Error("Failed to fetch available time slots");
                }

                const data = await response.json();
                if (mounted) {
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
    }, [date, treatmentId, doctorId]);

    if (!date) {
        return (
            <div className="flex items-center gap-2 p-3 text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl italic">
                <AccessTimeOutlinedIcon className="size-4 text-slate-400" />
                Please select a date first
            </div>
        );
    }

    if (!treatmentId) {
        return (
            <div className="flex items-center gap-2 p-3 text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl italic">
                <AccessTimeOutlinedIcon className="size-4 text-slate-400" />
                Please select a treatment first
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-8 bg-slate-50 border border-slate-200 rounded-xl">
                <AutorenewOutlinedIcon className="size-6 text-teal-600 animate-spin" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center gap-2 p-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl font-medium">
                <ErrorOutlineOutlinedIcon className="size-4 shrink-0 text-amber-600" />
                {error}
            </div>
        );
    }

    if (slots.length === 0) {
        return (
            <div className="flex items-center justify-center p-6 text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-xl font-medium">
                No slots available on this date.
            </div>
        );
    }

    const availableCount = slots.filter((s) => s.available).length;
    if (availableCount === 0) {
        const counts = new Map<string, number>();
        for (const s of slots as any[]) {
            const code = s.reasonCode || "BOOKED";
            counts.set(code, (counts.get(code) || 0) + 1);
        }
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        const summary =
            top === "PAST" ? "No times left today"
            : top === "HOLIDAY" ? "Clinic closed"
            : top === "LEAVE" ? "Doctor on leave"
            : "Day is fully booked";
        return (
            <div className="flex items-center justify-center p-6 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl font-medium">
                {summary}
            </div>
        );
    }

    const visibleSlots = showAll || slots.length <= 12 ? slots : slots.slice(0, 12);
    const groups = [
        { title: "Morning", items: visibleSlots.filter((s) => Number(s.value.split(":")[0]) < 12) },
        { title: "Afternoon", items: visibleSlots.filter((s) => { const h = Number(s.value.split(":")[0]); return h >= 12 && h < 17; }) },
        { title: "Evening", items: visibleSlots.filter((s) => Number(s.value.split(":")[0]) >= 17) },
    ].filter((g) => g.items.length > 0);

    return (
        <div className="space-y-3 max-h-[260px] overflow-y-auto pr-2 custom-scrollbar">
            {disabledHint && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                    {disabledHint}
                </p>
            )}
            {groups.map((g) => (
                <div key={g.title} className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{g.title}</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {g.items.map((slot: any) => {
                            const isSelected = value === slot.value;
                            const isDisabled = !slot.available;
                            const title = isDisabled ? (slot.reasonLabel || "Unavailable") : `${slot.label}–${slot.endLabel}`;
                            return (
                                <button
                                    key={slot.value}
                                    type="button"
                                    title={title}
                                    aria-disabled={isDisabled}
                                    onClick={() => {
                                        if (isDisabled) {
                                            setDisabledHint(`${slot.label}: ${slot.reasonLabel || "Unavailable"}`);
                                            return;
                                        }
                                        setDisabledHint(null);
                                        onChange(slot.value);
                                        if (onSlotSelect) onSlotSelect(slot);
                                    }}
                                    className={`relative px-2.5 py-2 text-xs font-semibold rounded-lg border transition-all duration-150
                                        ${isDisabled
                                            ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-70"
                                            : isSelected
                                                ? "bg-teal-600 border-teal-600 text-white shadow-md shadow-teal-600/20 cursor-pointer"
                                                : "bg-white border-slate-200 text-slate-700 hover:bg-teal-50/60 hover:border-teal-400 hover:text-teal-900 cursor-pointer shadow-2xs"
                                        }`}
                                >
                                    <div className="flex flex-col items-center gap-0.5">
                                        <span>{slot.label}–{slot.endLabel}</span>
                                        {isSelected && <span className="text-[9px] text-white/90 font-medium">Selected</span>}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
            {slots.length > 12 && (
                <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    className="w-full py-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 bg-teal-50/70 hover:bg-teal-100/70 rounded-lg border border-teal-200"
                >
                    {showAll ? "Show fewer times" : `Show more times (${slots.length - 12} more)`}
                </button>
            )}
        </div>
    );
}
