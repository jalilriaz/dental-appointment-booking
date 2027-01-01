"use client";

import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import { formatKarachiTime, getKarachiDateKey, getKarachiWeekStrip } from "@/lib/format";
import type { UpcomingScheduleItem } from "./types";

interface UpcomingScheduleCardProps {
    appointments: UpcomingScheduleItem[];
}

export default function UpcomingScheduleCard({ appointments }: UpcomingScheduleCardProps) {
    const weekDays = useMemo(() => getKarachiWeekStrip(), []);
    const todayKey = useMemo(() => getKarachiDateKey(new Date()), []);
    const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

    const grouped = useMemo(() => {
        const tomorrowDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const tomorrowKey = getKarachiDateKey(tomorrowDate);
        const list = selectedDateKey
            ? appointments.filter((a) => a.dateKey === selectedDateKey)
            : appointments;

        return {
            today: list.filter((a) => a.dateKey === todayKey),
            tomorrow: list.filter((a) => a.dateKey === tomorrowKey),
            later: list.filter((a) => a.dateKey > tomorrowKey),
        };
    }, [appointments, selectedDateKey, todayKey]);

    return (
        <div className="bg-white rounded-2xl p-5 border border-[#E7E2D8]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0ECE3]">
                <div>
                    <h2 className="text-base font-bold text-[#111111]">Upcoming appointments</h2>
                    <p className="text-xs text-[#666666]">Schedule in Asia/Karachi time</p>
                </div>
                {selectedDateKey && (
                    <button
                        type="button"
                        onClick={() => setSelectedDateKey(null)}
                        className="text-xs font-semibold text-[#8A5E00] hover:underline cursor-pointer"
                    >
                        Show all
                    </button>
                )}
            </div>

            <div className="py-3 border-b border-[#F0ECE3]">
                <p className="text-xs font-semibold text-[#525252] mb-2">
                    {weekDays[0]?.monthName} {weekDays[0]?.year}
                </p>
                <div className="grid grid-cols-7 gap-1.5" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                    {weekDays.map((day) => {
                        const active = selectedDateKey === day.dateKey;
                        return (
                            <button
                                key={day.dateKey}
                                type="button"
                                onClick={() => setSelectedDateKey(active ? null : day.dateKey)}
                                className={cn(
                                    "py-2 px-1 rounded-xl text-center cursor-pointer transition-colors flex flex-col items-center",
                                    active
                                        ? "bg-slate-900 text-white"
                                        : day.isToday
                                            ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]"
                                            : "border border-[#F0ECE3] text-[#525252] hover:bg-[#FAFAF9]"
                                )}
                            >
                                <span className="text-[10px] font-semibold">{day.dayName}</span>
                                <span className="text-xs font-bold mt-0.5">{day.dateNum}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="pt-3 space-y-3.5 h-[320px] overflow-y-auto pr-1.5 overscroll-contain [scrollbar-width:thin]">
                <ScheduleGroup label="Today" items={grouped.today} />
                <ScheduleGroup label="Tomorrow" items={grouped.tomorrow} />
                <ScheduleGroup label="Later" items={grouped.later} />
                {grouped.today.length === 0 && grouped.tomorrow.length === 0 && grouped.later.length === 0 && (
                    <p className="text-xs text-[#666666] text-center py-6">No upcoming visits found.</p>
                )}
            </div>
        </div>
    );
}

function ScheduleGroup({ label, items }: { label: string; items: UpcomingScheduleItem[] }) {
    if (items.length === 0) return null;
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#525252]">
                <span>{label}</span>
                <span className="text-[#737373]">{items.length}</span>
            </div>
            <div className="space-y-2">
                {items.map((item) => (
                    <div
                        key={item.id}
                        className="p-3 rounded-xl border border-[#E7E2D8] bg-[#FAFAF9] flex items-center justify-between gap-3"
                    >
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-[#111111] truncate">
                                    {item.patient?.name || "Patient"}
                                </span>
                                {item.patient?.isFirstVisit && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--accent-gold-border)]">
                                        New patient
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-[#666666] truncate mt-0.5">
                                {item.treatment.name} · {Math.round((new Date(item.endTime).getTime() - new Date(item.startTime).getTime()) / 60000)}m
                            </p>
                        </div>
                        <span className="text-xs font-semibold text-[#8A5E00] whitespace-nowrap">
                            {formatKarachiTime(item.startTime)}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}
