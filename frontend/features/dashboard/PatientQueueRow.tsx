"use client";

import MoreHorizOutlined from "@mui/icons-material/MoreHorizOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import Link from "next/link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/admin/shared";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import { formatKarachiDate, formatKarachiTime, formatPhoneDisplay } from "@/lib/format";
import type { DashboardQueueAppointment } from "./types";

interface PatientQueueRowProps {
    apt: DashboardQueueAppointment;
    role: "ADMIN" | "STAFF";
    busyId: string | null;
    onStatusChange: (aptId: string, nextStatus: string) => void;
    onCheckout: (apt: DashboardQueueAppointment) => void;
    onReschedule: (apt: DashboardQueueAppointment) => void;
    onExtend: (apt: DashboardQueueAppointment) => void;
    onRequestCancel: (apt: DashboardQueueAppointment) => void;
}

export default function PatientQueueRow({
    apt,
    role,
    busyId,
    onStatusChange,
    onCheckout,
    onReschedule,
    onExtend,
    onRequestCancel,
}: PatientQueueRowProps) {
    const pName = apt.patient?.name || "Patient";
    const initial = pName.charAt(0).toUpperCase();
    const isBusy = busyId === apt.id;
    const baseHref = role === "ADMIN" ? "/admin" : "/staff";
    const isActionable = ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(apt.status);

    return (
        <tr className="hover:bg-[#FAFAF9]/70 transition-colors">
            <td className="px-3 py-3">
                <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-full bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] font-bold flex items-center justify-center text-xs shrink-0">
                        {initial}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {apt.patient?.id ? (
                                <Link
                                    href={`${baseHref}/patients/${apt.patient.id}`}
                                    className="font-semibold text-[#111111] hover:text-[#111111] truncate"
                                >
                                    {pName}
                                </Link>
                            ) : (
                                <span className="font-semibold text-[#111111] truncate">{pName}</span>
                            )}
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F5F3EE] text-[#525252]">
                                {apt.patient?.isFirstVisit ? "First visit" : "Returning"}
                            </span>
                            {apt.isEmergency && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    Emergency
                                </span>
                            )}
                            <MedicalAlertBanner variant="badge" alerts={apt.patient?.medicalAlerts} allergies={apt.patient?.allergies} medications={apt.patient?.medications} />
                        </div>
                        <p className="2xl:hidden text-[11px] text-[#666666] mt-0.5 flex items-center gap-1 truncate">
                            <PhoneOutlined sx={{ fontSize: 12 }} className="text-[#737373] shrink-0" />
                            <span className="truncate">{formatPhoneDisplay(apt.patient?.phone)}</span>
                        </p>
                    </div>
                </div>
            </td>
            <td className="hidden 2xl:table-cell px-3 py-3 text-[#525252] whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                    <PhoneOutlined sx={{ fontSize: 13 }} className="text-[#737373]" />
                    {formatPhoneDisplay(apt.patient?.phone)}
                </span>
            </td>
            <td className="px-3 py-3 font-medium text-[#262626] max-w-[150px] truncate" title={apt.treatment.name}>
                {apt.treatment.name}
            </td>
            <td className="px-3 py-3 whitespace-nowrap">
                <div className="font-medium text-[#262626]">{formatKarachiTime(apt.startTime)}</div>
                <div className="text-[11px] text-[#666666]">{formatKarachiDate(apt.startTime, "short")}</div>
            </td>
            <td className="px-3 py-3 whitespace-nowrap">
                <StatusBadge status={apt.status} />
            </td>
            <td className="px-3 py-3 text-right whitespace-nowrap">
                <div className="inline-flex items-center gap-1.5">
                    {(apt.status === "SCHEDULED" || apt.status === "CONFIRMED" || apt.status === "RESCHEDULED") && (
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onStatusChange(apt.id, "ARRIVED")}
                            className="px-2 py-1 rounded-lg text-xs font-semibold border border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2] cursor-pointer disabled:opacity-50"
                        >
                            Mark arrived
                        </button>
                    )}
                    {apt.status === "ARRIVED" && (
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onStatusChange(apt.id, "IN_PROGRESS")}
                            className="px-2 py-1 rounded-lg text-xs font-semibold border border-[#EADBC1] text-[#8A5E00] bg-[#FFFDF2] hover:bg-[#FEF3C7] cursor-pointer disabled:opacity-50"
                        >
                            Start
                        </button>
                    )}
                    {isActionable && (
                        <>
                            <button type="button" disabled={isBusy} onClick={() => onCheckout(apt)} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] cursor-pointer disabled:opacity-50">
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
                        </>
                    )}
                </div>
            </td>
        </tr>
    );
}
