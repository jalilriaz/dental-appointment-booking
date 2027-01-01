"use client";

import Link from "next/link";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import MoreHorizOutlined from "@mui/icons-material/MoreHorizOutlined";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/admin/shared";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import { formatKarachiDate, formatKarachiTime, formatPhoneDisplay } from "@/lib/format";
import PatientQueueRow from "./PatientQueueRow";
import type { DashboardQueueAppointment } from "./types";

interface PatientQueueTableProps {
    appointments: DashboardQueueAppointment[];
    role: "ADMIN" | "STAFF";
    busyId: string | null;
    onStatusChange: (aptId: string, nextStatus: string) => void;
    onCheckout: (apt: DashboardQueueAppointment) => void;
    onReschedule: (apt: DashboardQueueAppointment) => void;
    onExtend: (apt: DashboardQueueAppointment) => void;
    onRequestCancel: (apt: DashboardQueueAppointment) => void;
}

export default function PatientQueueTable({
    appointments,
    role,
    busyId,
    onStatusChange,
    onCheckout,
    onReschedule,
    onExtend,
    onRequestCancel,
}: PatientQueueTableProps) {
    const baseHref = role === "ADMIN" ? "/admin" : "/staff";

    return (
        <>
            {/* Mobile Stacked Cards (< md) */}
            <div className="md:hidden divide-y divide-[#F0ECE3] bg-white">
                {appointments.length === 0 ? (
                    <div className="py-10 px-4 text-center text-xs text-[#666666]">
                        No appointments match the selected date or status.
                    </div>
                ) : (
                    appointments.map((apt) => {
                        const pName = apt.patient?.name || "Patient";
                        const isBusy = busyId === apt.id;
                        const isActionable = ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(apt.status);

                        return (
                            <div key={apt.id} className="p-4 space-y-2.5 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            {apt.patient?.id ? (
                                                <Link href={`${baseHref}/patients/${apt.patient.id}`} className="font-bold text-[#111111] hover:text-[#111111] truncate">
                                                    {pName}
                                                </Link>
                                            ) : (
                                                <span className="font-bold text-[#111111] truncate">{pName}</span>
                                            )}
                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F5F3EE] text-[#525252]">
                                                {apt.patient?.isFirstVisit ? "First visit" : "Returning"}
                                            </span>
                                            {apt.isEmergency && (
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                                    Emergency
                                                </span>
                                            )}
                                        </div>
                                        <MedicalAlertBanner
                                            variant="badge"
                                            alerts={apt.patient?.medicalAlerts}
                                            allergies={apt.patient?.allergies}
                                            medications={apt.patient?.medications}
                                        />
                                        <p className="text-[11px] text-[#666666] flex items-center gap-1">
                                            <PhoneOutlined sx={{ fontSize: 12 }} />
                                            <span>{formatPhoneDisplay(apt.patient?.phone)}</span>
                                        </p>
                                    </div>
                                    <StatusBadge status={apt.status} />
                                </div>

                                <div className="flex items-center justify-between gap-2 text-[11px] bg-[#FAFAF9] rounded-xl px-3 py-2 border border-[#F0ECE3]">
                                    <span className="font-semibold text-[#262626] truncate">{apt.treatment.name}</span>
                                    <span className="text-[#525252] whitespace-nowrap font-medium">
                                        {formatKarachiTime(apt.startTime)} · {formatKarachiDate(apt.startTime, "short")}
                                    </span>
                                </div>

                                {isActionable && (
                                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                                        {(apt.status === "SCHEDULED" || apt.status === "CONFIRMED" || apt.status === "RESCHEDULED") && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => onStatusChange(apt.id, "ARRIVED")}
                                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] cursor-pointer disabled:opacity-50"
                                            >
                                                Mark arrived
                                            </button>
                                        )}
                                        {apt.status === "ARRIVED" && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => onStatusChange(apt.id, "IN_PROGRESS")}
                                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#EADBC1] text-[#8A5E00] bg-[#FFFDF2] hover:bg-[#FEF3C7] cursor-pointer disabled:opacity-50"
                                            >
                                                Start
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => onCheckout(apt)}
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] cursor-pointer disabled:opacity-50"
                                        >
                                            Complete
                                        </button>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button type="button" aria-label={`More actions for ${pName}`} disabled={isBusy} className="p-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#F5F3EE] cursor-pointer">
                                                    <MoreHorizOutlined sx={{ fontSize: 16 }} />
                                                </button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="bg-white border-[#E7E2D8]">
                                                <DropdownMenuItem onClick={() => onCheckout(apt)}>Check out &amp; collect payment</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onExtend(apt)}>Extend visit</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onReschedule(apt)}>Reschedule</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onStatusChange(apt.id, "Not_Visited")}>Mark missed</DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => onRequestCancel(apt)} className="text-rose-600 focus:text-rose-600">Cancel appointment</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Tablet & Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFAF9]/90 border-b border-[#E7E2D8] text-[#666666] font-semibold">
                        <tr>
                            <th className="px-3 py-2.5 whitespace-nowrap">Patient</th>
                            <th className="hidden 2xl:table-cell px-3 py-2.5 whitespace-nowrap">Phone</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">Treatment</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">Schedule</th>
                            <th className="px-3 py-2.5 whitespace-nowrap">Status</th>
                            <th className="px-3 py-2.5 text-right whitespace-nowrap">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3] bg-white">
                        {appointments.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="py-10 text-center text-[#666666]">
                                    No appointments match the selected date or status.
                                </td>
                            </tr>
                        ) : (
                            appointments.map((apt) => (
                                <PatientQueueRow
                                    key={apt.id}
                                    apt={apt}
                                    role={role}
                                    busyId={busyId}
                                    onStatusChange={onStatusChange}
                                    onCheckout={onCheckout}
                                    onReschedule={onReschedule}
                                    onExtend={onExtend}
                                    onRequestCancel={onRequestCancel}
                                />
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </>
    );
}
