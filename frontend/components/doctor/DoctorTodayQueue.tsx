"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import PlayArrowOutlined from "@mui/icons-material/PlayArrowOutlined";
import CheckCircleOutlineOutlined from "@mui/icons-material/CheckCircleOutlineOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import MedicalServicesOutlined from "@mui/icons-material/MedicalServicesOutlined";
import { changeAppointmentStatusAction } from "@/app/actions/appointments";
import { StatCard, StatusBadge } from "@/components/admin/shared";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import FollowUpInstructionBox from "@/components/appointments/FollowUpInstructionBox";
import { formatKarachiTime } from "@/lib/format";
import type { DoctorQueueItem } from "@/lib/data/doctorDashboard";

interface Props {
    doctorName: string;
    counts: { waiting: number; withDoctor: number; completed: number; pendingFollowUps: number; overdueLabs: number };
    nextPatient: DoctorQueueItem | null;
    queue: DoctorQueueItem[];
}

export default function DoctorTodayQueue({ doctorName, counts, nextPatient, queue }: Props) {
    const router = useRouter();
    const [busyId, setBusyId] = useState<string | null>(null);
    const [editingFollowUpId, setEditingFollowUpId] = useState<string | null>(null);

    const updateStatus = async (aptId: string, nextStatus: string) => {
        setBusyId(aptId);
        try {
            const res = await changeAppointmentStatusAction(aptId, nextStatus);
            if (!res.success) throw new Error(res.error || "Status update failed");
            toast.success(nextStatus === "IN_PROGRESS" ? "Patient marked With doctor" : "Visit marked Completed");
            router.refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update visit");
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Good day, {doctorName}</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Today&apos;s clinical queue, active consultations, and pending follow-ups.</p>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <StatCard label="Waiting" value={counts.waiting} icon={<AccessTimeOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
                <StatCard label="With doctor" value={counts.withDoctor} icon={<MedicalServicesOutlined sx={{ fontSize: 18 }} />} iconTone="teal" />
                <StatCard label="Completed today" value={counts.completed} icon={<CheckCircleOutlineOutlined sx={{ fontSize: 18 }} />} iconTone="emerald" />
                <StatCard label="Overdue lab orders" value={counts.overdueLabs} icon={<BiotechOutlined sx={{ fontSize: 18 }} />} iconTone={counts.overdueLabs > 0 ? "amber" : "teal"} />
            </div>

            {nextPatient && (
                <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800">Next Patient</p>
                        <div className="flex items-center gap-2 flex-wrap">
                            <Link href={`/doctor/patients/${nextPatient.patient?.id}`} className="text-sm font-bold text-slate-900 hover:text-teal-700">
                                {nextPatient.patient?.name || "Patient"}
                            </Link>
                            <span className="text-xs font-medium text-slate-600">{formatKarachiTime(nextPatient.startTime)} · {nextPatient.treatment.name}</span>
                            <StatusBadge status={nextPatient.status} />
                            <MedicalAlertBanner variant="badge" alerts={nextPatient.patient?.medicalAlerts} allergies={nextPatient.patient?.allergies} />
                        </div>
                    </div>
                    {nextPatient.status === "ARRIVED" && (
                        <button type="button" disabled={busyId === nextPatient.id} onClick={() => updateStatus(nextPatient.id, "IN_PROGRESS")} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                            <PlayArrowOutlined sx={{ fontSize: 16 }} /> Start consultation
                        </button>
                    )}
                </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">Today&apos;s Queue ({queue.length})</h2>
                    {counts.pendingFollowUps > 0 && <span className="text-[11px] font-semibold text-amber-700">{counts.pendingFollowUps} completed visit(s) missing follow-up instruction</span>}
                </div>
                {queue.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-500">No appointments scheduled for today.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {queue.map((a) => (
                            <div key={a.id} className="p-4 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-bold text-slate-700">{formatKarachiTime(a.startTime)}</span>
                                            {a.patient?.id ? (
                                                <Link href={`/doctor/patients/${a.patient.id}`} className="text-sm font-bold text-slate-900 hover:text-teal-700">{a.patient.name}</Link>
                                            ) : <span className="text-sm font-bold text-slate-900">Patient</span>}
                                            {a.patient?.isNewPatient && <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">New</span>}
                                            {a.isEmergency && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">Emergency</span>}
                                            <MedicalAlertBanner variant="badge" alerts={a.patient?.medicalAlerts} allergies={a.patient?.allergies} />
                                            <StatusBadge status={a.status} />
                                        </div>
                                        <p className="text-xs text-slate-600">{a.treatment.name} ({a.treatment.durationMin} min){a.followUpInstruction ? ` · Follow-up: ${a.followUpInstruction}` : ""}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {a.status === "ARRIVED" && (
                                            <button type="button" disabled={busyId === a.id} onClick={() => updateStatus(a.id, "IN_PROGRESS")} className="px-2.5 py-1 rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-800 hover:bg-cyan-100 text-xs font-semibold cursor-pointer disabled:opacity-50">Start</button>
                                        )}
                                        {(a.status === "ARRIVED" || a.status === "IN_PROGRESS") && (
                                            <button type="button" disabled={busyId === a.id} onClick={() => updateStatus(a.id, "COMPLETED")} className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">Complete</button>
                                        )}
                                        <button type="button" onClick={() => setEditingFollowUpId(editingFollowUpId === a.id ? null : a.id)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer">
                                            Follow-up
                                        </button>
                                        {a.patient?.id && (
                                            <Link href={`/doctor/patients/${a.patient.id}`} className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold">Chart</Link>
                                        )}
                                    </div>
                                </div>
                                {editingFollowUpId === a.id && (
                                    <FollowUpInstructionBox appointmentId={a.id} initialValue={a.followUpInstruction} canEdit onSaved={() => router.refresh()} />
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
