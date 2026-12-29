"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Calendar,
    CheckCircle2,
    Clock,
    Users,
    FileText,
    Play,
    Check,
    CalendarPlus,
    ArrowRight,
    ClipboardCheck,
} from "lucide-react";
import { PageHeader } from "@/components/admin/shared";
import MedicalAlertBanner, { isDiabeticAlert } from "@/components/shared/MedicalAlertBanner";
import SchedulePatientSessionDialog from "@/components/shared/SchedulePatientSessionDialog";
import ClinicalNoteDialog from "@/components/admin/ClinicalNoteDialog";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";
import type { OdontogramData } from "@/components/admin/OdontogramChart";

interface SerializedClinicalNote {
    id: string;
    diagnosis: string | null;
    treatmentDone: string;
    prescription: string | null;
    remarks: string | null;
    odontogramData?: Record<string, unknown> | null;
    createdAt: string;
    updatedAt: string;
}

interface DoctorAppointmentRow {
    id: string;
    startTime: string;
    endTime: string;
    status: string;
    notes: string | null;
    guestPhone?: string | null;
    patient: {
        id: string;
        name: string;
        phone: string | null;
        patientCode: number | null;
        medicalAlerts: string | null;
        allergies?: string[] | null;
        medications?: string[] | null;
    };
    treatment: { id: string; name: string; durationMin: number };
    patientTreatment?: { id: string; clinicalStatus: string } | null;
    latestNote: SerializedClinicalNote | null;
}

const STATUS_BADGE: Record<string, string> = {
    SCHEDULED: "bg-slate-100 text-slate-700 border-slate-200",
    CONFIRMED: "bg-sky-50 text-sky-700 border-sky-200",
    RESCHEDULED: "bg-amber-50 text-amber-700 border-amber-200",
    ARRIVED: "bg-cyan-50 text-cyan-800 border-cyan-200",
    IN_PROGRESS: "bg-teal-50 text-teal-800 border-teal-300",
    COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

function formatTimeShort(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateShort(iso: string) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function DoctorDashboardClient({
    doctorId,
    doctorName,
    todayAppointments,
    stats,
}: {
    doctorId: string;
    doctorName: string;
    todayAppointments: DoctorAppointmentRow[];
    stats: { totalToday: number; completedToday: number; remainingToday: number; totalPatients: number };
}) {
    const router = useRouter();
    const [busyId, setBusyId] = useState<string | null>(null);
    const [followUpTarget, setFollowUpTarget] = useState<{
        patient: DoctorAppointmentRow["patient"];
        treatmentId: string;
        planId?: string;
        treatmentName?: string;
    } | null>(null);

    const nextPatient = todayAppointments.find((a) =>
        ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(a.status)
    );

    const completionPct =
        stats.totalToday > 0 ? Math.round((stats.completedToday / stats.totalToday) * 100) : 0;

    async function updateStatus(apt: DoctorAppointmentRow, status: "IN_PROGRESS" | "COMPLETED") {
        setBusyId(apt.id);
        try {
            const res = await fetch(`/api/doctor/appointments/${apt.id}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to update status");

            if (status === "COMPLETED" && !apt.latestNote) {
                toast.success("Visit marked completed. Tip: add clinical notes when ready.");
            } else {
                toast.success(
                    status === "IN_PROGRESS" ? "Visit started — patient is in chair." : "Visit marked as completed."
                );
            }
            router.refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Update failed");
        } finally {
            setBusyId(null);
        }
    }

    return (
        <div className="space-y-6">
            <LiveAppointmentsSync />
            <PageHeader
                title={`Welcome, ${doctorName}`}
                subtitle="Your daily clinical schedule, active patient queue, and charting shortcuts."
            />

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 transition-colors hover:border-slate-300">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Today&apos;s Visits
                        </p>
                        <div className="size-8 rounded-xl bg-cyan-50 text-cyan-700 border border-cyan-200 flex items-center justify-center">
                            <Calendar className="size-4" />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 tabular-nums mt-2">{stats.totalToday}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Scheduled for today</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 transition-colors hover:border-emerald-200">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                            Completed Today
                        </p>
                        <div className="size-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
                            <CheckCircle2 className="size-4" />
                        </div>
                    </div>
                    <div className="flex items-baseline gap-2 mt-2">
                        <p className="text-2xl font-black text-slate-900 tabular-nums">{stats.completedToday}</p>
                        <span className="text-xs font-bold text-emerald-700 tabular-nums">({completionPct}%)</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-2">
                        <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                            style={{ width: `${completionPct}%` }}
                        />
                    </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 transition-colors hover:border-teal-200">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                            Remaining
                        </p>
                        <div className="size-8 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
                            <Clock className="size-4" />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 tabular-nums mt-2">{stats.remainingToday}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Waiting or in chair</p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 transition-colors hover:border-slate-300">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            My Patients
                        </p>
                        <div className="size-8 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
                            <Users className="size-4" />
                        </div>
                    </div>
                    <p className="text-2xl font-black text-slate-900 tabular-nums mt-2">{stats.totalPatients}</p>
                    <Link href="/doctor/patients" className="text-[11px] font-semibold text-teal-700 hover:underline mt-0.5 inline-block">
                        View directory →
                    </Link>
                </div>
            </div>

            {/* Next Patient Spotlight */}
            {nextPatient && (
                <div className="bg-gradient-to-r from-teal-50/90 via-cyan-50/50 to-white border border-teal-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                                {nextPatient.status === "IN_PROGRESS" ? "In Chair Now" : "Next Patient"}
                            </span>
                            {nextPatient.patient.patientCode && (
                                <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md tabular-nums">
                                    #{nextPatient.patient.patientCode}
                                </span>
                            )}
                            <span className="text-xs font-semibold text-slate-600 tabular-nums">
                                {formatTimeShort(nextPatient.startTime)} – {formatTimeShort(nextPatient.endTime)}
                            </span>
                        </div>
                        <h2 className="text-lg font-black text-slate-900 tracking-tight">
                            {nextPatient.patient.name}
                            <span className="font-semibold text-slate-500 mx-1.5">·</span>
                            <span className="font-bold text-teal-800">{nextPatient.treatment.name}</span>
                        </h2>
                        {nextPatient.patient.medicalAlerts && (
                            <MedicalAlertBanner variant="badge" alerts={nextPatient.patient.medicalAlerts} className="mt-1" />
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                            href={`/doctor/patients/${nextPatient.patient.id}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-teal-200 hover:border-teal-300 hover:bg-teal-50/50 text-xs font-bold text-teal-900 transition-colors cursor-pointer"
                        >
                            <FileText className="size-3.5" />
                            <span>Open Chart</span>
                        </Link>

                        {nextPatient.status !== "IN_PROGRESS" && nextPatient.status !== "COMPLETED" ? (
                            <button
                                type="button"
                                disabled={busyId === nextPatient.id}
                                onClick={() => updateStatus(nextPatient, "IN_PROGRESS")}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <Play className="size-3.5 fill-current" />
                                <span>Start Visit</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={busyId === nextPatient.id}
                                onClick={() => updateStatus(nextPatient, "COMPLETED")}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <Check className="size-3.5" />
                                <span>Complete Visit</span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Today's Appointments */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Today&apos;s Appointments</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            Click Open Chart for full history, or Add/Edit Notes directly from the queue.
                        </p>
                    </div>
                    <Link
                        href="/doctor/calendar"
                        className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline"
                    >
                        <span>Full Calendar</span>
                        <ArrowRight className="size-3.5" />
                    </Link>
                </div>

                {todayAppointments.length === 0 ? (
                    <div className="p-8 text-center">
                        <Calendar className="size-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700">No appointments scheduled for today</p>
                        <p className="text-xs text-slate-500 mt-1">New bookings will appear here automatically.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {todayAppointments.map((apt) => {
                            const bookedMins = apt.endTime
                                ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000))
                                : apt.treatment.durationMin;
                            const badgeCls = STATUS_BADGE[apt.status] || "bg-slate-100 text-slate-700 border-slate-200";
                            const canFollowUp = apt.status === "IN_PROGRESS" || apt.status === "COMPLETED";

                            return (
                                <div
                                    key={apt.id}
                                    className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 text-xs transition-colors hover:bg-slate-50/70 ${
                                        isDiabeticAlert(apt.patient.medicalAlerts) ? "border-l-4 border-l-red-600 bg-red-50/20" : ""
                                    }`}
                                >
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-bold tabular-nums">
                                                {formatTimeShort(apt.startTime)}
                                            </span>
                                            <span className="text-sm font-extrabold text-slate-900 truncate">
                                                {apt.patient.name}
                                            </span>
                                            {apt.patient.patientCode && (
                                                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                                                    #{apt.patient.patientCode}
                                                </span>
                                            )}
                                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${badgeCls}`}>
                                                {apt.status.replace("_", " ")}
                                            </span>
                                            {apt.latestNote ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                                    <ClipboardCheck className="size-3" />
                                                    Note Saved
                                                </span>
                                            ) : (
                                                <span className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 text-[10px] font-semibold">
                                                    Pending Note
                                                </span>
                                            )}
                                        </div>

                                        <div className="text-slate-600">
                                            <span className="font-semibold text-slate-800">{apt.treatment.name}</span>
                                            <span className="text-slate-400 mx-1.5">·</span>
                                            <span>{bookedMins} min</span>
                                        </div>

                                        {apt.patient.medicalAlerts && (
                                            <MedicalAlertBanner variant="badge" alerts={apt.patient.medicalAlerts} />
                                        )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <Link
                                            href={`/doctor/patients/${apt.patient.id}`}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
                                        >
                                            <FileText className="size-3.5 text-slate-500" />
                                            <span>Open Chart</span>
                                        </Link>

                                        <ClinicalNoteDialog
                                            appointmentId={apt.id}
                                            patientName={apt.patient.name}
                                            treatmentName={apt.treatment.name}
                                            appointmentDate={formatDateShort(apt.startTime)}
                                            medicalAlerts={apt.patient.medicalAlerts}
                                            allergies={apt.patient.allergies}
                                            medications={apt.patient.medications}
                                            useDoctorEndpoint={true}
                                            initialCaseOutcome={
                                                apt.patientTreatment?.clinicalStatus === "IN_PROGRESS" ? "ONGOING" : "COMPLETED"
                                            }
                                            existingNote={
                                                apt.latestNote
                                                    ? {
                                                          id: apt.latestNote.id,
                                                          diagnosis: apt.latestNote.diagnosis,
                                                          treatmentDone: apt.latestNote.treatmentDone,
                                                          prescription: apt.latestNote.prescription,
                                                          remarks: apt.latestNote.remarks,
                                                          odontogramData:
                                                              (apt.latestNote.odontogramData as OdontogramData | null) ?? null,
                                                          createdAt: apt.latestNote.createdAt,
                                                          updatedAt: apt.latestNote.updatedAt,
                                                      }
                                                    : null
                                            }
                                            onRequestNextSession={() =>
                                                setFollowUpTarget({
                                                    patient: apt.patient,
                                                    treatmentId: apt.treatment.id,
                                                    planId: apt.patientTreatment?.id,
                                                    treatmentName: apt.treatment.name,
                                                })
                                            }
                                            onNoteSaved={() => router.refresh()}
                                            customTrigger={
                                                <button
                                                    type="button"
                                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition-colors cursor-pointer ${
                                                        apt.latestNote
                                                            ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100"
                                                            : "border-teal-200 bg-teal-50/70 text-teal-800 hover:bg-teal-100"
                                                    }`}
                                                >
                                                    <FileText className="size-3.5" />
                                                    <span>{apt.latestNote ? "Edit Note" : "+ Clinical Note"}</span>
                                                </button>
                                            }
                                        />

                                        {canFollowUp && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setFollowUpTarget({
                                                        patient: apt.patient,
                                                        treatmentId: apt.treatment.id,
                                                        planId: apt.patientTreatment?.id,
                                                        treatmentName: apt.treatment.name,
                                                    })
                                                }
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold text-teal-800 hover:bg-teal-50 hover:border-teal-200 transition-colors cursor-pointer"
                                                title="Schedule next follow-up visit with pre-selected treatment"
                                            >
                                                <CalendarPlus className="size-3.5 text-teal-700" />
                                                <span>Follow-Up</span>
                                            </button>
                                        )}

                                        {apt.status !== "IN_PROGRESS" && apt.status !== "COMPLETED" && (
                                            <button
                                                type="button"
                                                disabled={busyId === apt.id}
                                                onClick={() => updateStatus(apt, "IN_PROGRESS")}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                <Play className="size-3 fill-current" />
                                                <span>Start</span>
                                            </button>
                                        )}
                                        {apt.status !== "COMPLETED" && (
                                            <button
                                                type="button"
                                                disabled={busyId === apt.id}
                                                onClick={() => updateStatus(apt, "COMPLETED")}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                <Check className="size-3" />
                                                <span>Complete</span>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {followUpTarget && (
                <SchedulePatientSessionDialog
                    open={Boolean(followUpTarget)}
                    onOpenChange={(open) => {
                        if (!open) setFollowUpTarget(null);
                    }}
                    patient={{
                        id: followUpTarget.patient.id,
                        name: followUpTarget.patient.name,
                        phone: followUpTarget.patient.phone || "",
                        patientCode: followUpTarget.patient.patientCode,
                    }}
                    defaultTreatmentId={followUpTarget.treatmentId}
                    plan={
                        followUpTarget.planId && followUpTarget.treatmentName
                            ? {
                                  id: followUpTarget.planId,
                                  treatmentId: followUpTarget.treatmentId,
                                  treatmentName: followUpTarget.treatmentName,
                              }
                            : null
                    }
                    lockedDoctorId={doctorId}
                    lockedDoctorName={doctorName}
                    onSuccess={() => {
                        setFollowUpTarget(null);
                        router.refresh();
                    }}
                />
            )}
        </div>
    );
}
