"use client";

import MoreHorizOutlined from "@mui/icons-material/MoreHorizOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import Link from "next/link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/admin/shared";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import { formatKarachiDate, formatKarachiTime, formatPhoneDisplay } from "@/lib/format";
import { getWorkspaceBasePath } from "@/lib/auth/role-permissions";
import type { DashboardQueueAppointment } from "./types";

interface PatientQueueRowProps {
    apt: DashboardQueueAppointment;
    role: "ADMIN" | "STAFF";
    busyId: string | null;
    allowStaffCompleteFallback?: boolean;
    onStatusChange: (aptId: string, nextStatus: string, reason?: string) => void;
    onCheckout: (apt: DashboardQueueAppointment) => void;
    onReschedule: (apt: DashboardQueueAppointment) => void;
    onRequestCancel: (apt: DashboardQueueAppointment) => void;
}

export default function PatientQueueRow({
    apt,
    role,
    busyId,
    allowStaffCompleteFallback = true,
    onStatusChange,
    onCheckout,
    onReschedule,
    onRequestCancel,
}: PatientQueueRowProps) {
    const pName = apt.patient?.name || "Patient";
    const initial = pName.charAt(0).toUpperCase();
    const isBusy = busyId === apt.id;
    const baseHref = getWorkspaceBasePath(role);
    const isActionable = ["SCHEDULED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(apt.status);

    return (
        <tr className="hover:bg-slate-50/70 transition-colors">
            <td className="px-3 py-3">
                <div className="flex items-center gap-2.5">
                    <div className="size-8 rounded-full bg-teal-50 border border-teal-200/80 text-teal-800 font-bold flex items-center justify-center text-xs shrink-0">
                        {initial}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {apt.patient?.id ? (
                                <Link
                                    href={`${baseHref}/patients/${apt.patient.id}`}
                                    className="font-semibold text-slate-900 hover:text-teal-700 truncate"
                                >
                                    {pName}
                                </Link>
                            ) : (
                                <span className="font-semibold text-slate-900 truncate">{pName}</span>
                            )}
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                                {apt.patient?.isFirstVisit ? "First visit" : "Returning"}
                            </span>
                            {apt.isEmergency && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                    Emergency
                                </span>
                            )}
                            <MedicalAlertBanner variant="badge" alerts={apt.patient?.medicalAlerts} allergies={apt.patient?.allergies} medications={apt.patient?.medications} />
                        </div>
                        {apt.followUpInstruction && (
                            <p className="text-[11px] text-teal-800 bg-teal-50/80 border border-teal-200/80 rounded px-1.5 py-0.5 mt-1 truncate max-w-[260px]" title={apt.followUpInstruction}>
                                Follow-up: {apt.followUpInstruction}
                            </p>
                        )}
                    </div>
                </div>
            </td>
            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                    <PhoneOutlined sx={{ fontSize: 13 }} className="text-slate-400" />
                    {formatPhoneDisplay(apt.patient?.phone)}
                </span>
            </td>
            <td className="px-3 py-3 font-medium text-slate-800 whitespace-nowrap">
                {apt.treatment.name}
            </td>
            <td className="px-3 py-3 whitespace-nowrap">
                <div className="font-medium text-slate-800">{formatKarachiTime(apt.startTime)}</div>
                <div className="text-[11px] text-slate-500">{formatKarachiDate(apt.startTime, "short")}</div>
            </td>
            <td className="px-3 py-3 whitespace-nowrap">
                <StatusBadge status={apt.status} />
            </td>
            <td className="px-3 py-3 text-right whitespace-nowrap">
                <div className="inline-flex items-center gap-1.5">
                    {(apt.status === "SCHEDULED" || apt.status === "RESCHEDULED") && (
                        <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onStatusChange(apt.id, "ARRIVED")}
                            className="px-2 py-1 rounded-lg text-xs font-semibold border border-teal-200 text-teal-700 hover:bg-teal-50 cursor-pointer disabled:opacity-50"
                        >
                            Mark arrived
                        </button>
                    )}
                    {isActionable && (
                        <>
                            <button type="button" disabled={isBusy} onClick={() => onCheckout(apt)} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer disabled:opacity-50">
                                Check out
                            </button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button type="button" aria-label={`More actions for ${pName}`} disabled={isBusy} className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer">
                                        <MoreHorizOutlined sx={{ fontSize: 16 }} />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="bg-white border-slate-200">
                                    <DropdownMenuItem onClick={() => onCheckout(apt)}>Check out &amp; collect payment</DropdownMenuItem>
                                    {allowStaffCompleteFallback ? (
                                        <DropdownMenuItem
                                            onClick={() => {
                                                const reason = window.prompt("Reason for completing visit on doctor's behalf (3-300 chars):");
                                                if (reason && reason.trim().length >= 3) {
                                                    onStatusChange(apt.id, "COMPLETED", reason.trim());
                                                }
                                            }}
                                        >
                                            Mark completed (fallback)
                                        </DropdownMenuItem>
                                    ) : (
                                        <DropdownMenuItem disabled className="text-slate-400">
                                            Doctor completes visits
                                        </DropdownMenuItem>
                                    )}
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
