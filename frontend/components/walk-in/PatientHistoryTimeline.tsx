"use client";

import React from "react";
import MedicalServicesOutlinedIcon from "@mui/icons-material/MedicalServicesOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import StatusBadge from "@/components/shared/StatusBadge";
import { formatDate, formatTime } from "@/lib/utils";

interface PatientHistoryTimelineProps {
    appointments: {
        id: string;
        startTime: string;
        endTime: string;
        status: string;
        bookedBy?: string;
        price: number;
        notes: string | null;
        doctor?: {
            id: string;
            name: string;
            role?: string;
            operatory?: string;
        } | null;
        treatment: { name: string; price: number; durationMin: number };
    }[];
    channelBadgeRenderer: (channel?: string) => React.ReactNode;
}

export default function PatientHistoryTimeline({
    appointments,
    channelBadgeRenderer,
}: PatientHistoryTimelineProps) {
    const filteredAppointments = appointments;

    return (
        <div className="bg-white rounded-3xl border border-[#E7E2D8] shadow-2xs overflow-hidden">
            <div className="px-6 py-4 border-b border-[#F0ECE3] bg-[#FAFAF9]/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h3 className="text-sm font-extrabold text-[#111111]">Treatment &amp; Visit Log</h3>
                    <p className="text-[11px] text-[#666666] font-medium">All clinical visits and reception walk-in appointments</p>
                </div>
            </div>

            {filteredAppointments.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                    <AssignmentOutlinedIcon sx={{ fontSize: 32 }} className="text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-[#404040]">No Appointments Found</p>
                    <p className="text-[11px] text-[#737373]">No visits recorded under this channel filter.</p>
                </div>
            ) : (
                <div className="divide-y divide-[#F0ECE3] max-h-[500px] overflow-y-auto">
                    {filteredAppointments.map((apt) => (
                        <div key={apt.id} className="p-4 sm:p-5 space-y-2.5 hover:bg-[#FAFAF9] transition-colors">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                                <div className="flex items-center gap-2.5">
                                    <div className="size-9 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] flex items-center justify-center shrink-0">
                                        <MedicalServicesOutlinedIcon sx={{ fontSize: 16, color: "#CA8A04" }} />
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="text-xs sm:text-sm font-black text-[#111111]">
                                                {apt.treatment.name}
                                            </p>
                                            {channelBadgeRenderer(apt.bookedBy)}
                                        </div>
                                        <p className="text-[11px] text-[#666666] font-medium mt-0.5">
                                            {formatDate(apt.startTime, "short")} · {formatTime(apt.startTime)}
                                            {apt.doctor && (
                                                <span className="text-[#525252] font-bold ml-1.5">
                                                    · {apt.doctor.name} {apt.doctor.operatory ? `(${apt.doctor.operatory.split("·")[0].trim()})` : ""}
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2.5 self-end sm:self-auto">
                                    <span className="text-xs font-black text-[#262626]">
                                        Rs. {apt.price.toLocaleString()}
                                    </span>
                                    <StatusBadge status={apt.status} />
                                </div>
                            </div>

                            {/* Booking notes / presenting complaints */}
                            {apt.notes && (
                                <div className="p-2.5 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8]/70 text-[11px] text-[#525252]">
                                    <span className="font-extrabold text-[#262626]">Booking Note:</span> {apt.notes}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
