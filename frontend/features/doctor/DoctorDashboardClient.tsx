"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/shared";
import MedicalAlertBanner, { isDiabeticAlert } from "@/components/shared/MedicalAlertBanner";
import SchedulePatientSessionDialog from "@/components/shared/SchedulePatientSessionDialog";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";

interface DoctorAppointmentRow {
    id: string;
    startTime: string;
    endTime: string;
    status: string;
    notes: string | null;
    patient: { id: string; name: string; phone: string | null; patientCode: number | null; medicalAlerts: string | null };
    treatment: { name: string; durationMin: number };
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
    const [noteApt, setNoteApt] = useState<DoctorAppointmentRow | null>(null);
    const [schedulePatient, setSchedulePatient] = useState<DoctorAppointmentRow["patient"] | null>(null);
    const [diagnosis, setDiagnosis] = useState("");
    const [treatmentDone, setTreatmentDone] = useState("");
    const [remarks, setRemarks] = useState("");
    const [savingNote, setSavingNote] = useState(false);

    const nextPatient = todayAppointments.find((a) => ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"].includes(a.status));

    async function updateStatus(id: string, status: "IN_PROGRESS" | "COMPLETED") {
        setBusyId(id);
        try {
            const res = await fetch(`/api/doctor/appointments/${id}/status`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to update status");
            toast.success(`Appointment marked as ${status}.`);
            router.refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Update failed");
        } finally {
            setBusyId(null);
        }
    }

    async function saveClinicalNote(e: React.FormEvent) {
        e.preventDefault();
        if (!noteApt) return;
        setSavingNote(true);
        try {
            const res = await fetch(`/api/doctor/appointments/${noteApt.id}/notes`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ diagnosis, treatmentDone, remarks }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save note");
            toast.success("Clinical note saved.");
            setNoteApt(null);
            setDiagnosis("");
            setTreatmentDone("");
            setRemarks("");
            router.refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save note");
        } finally {
            setSavingNote(false);
        }
    }

    return (
        <div className="space-y-6">
            <LiveAppointmentsSync />
            <PageHeader
                title={`Welcome, ${doctorName}`}
                subtitle="Your daily clinical schedule, next patient, and quick actions."
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: "Today's Appointments", value: stats.totalToday },
                    { label: "Completed Today", value: stats.completedToday },
                    { label: "Remaining", value: stats.remainingToday },
                    { label: "My Patients", value: stats.totalPatients },
                ].map((kpi) => (
                    <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-4">
                        <p className="text-[11px] font-bold uppercase text-slate-400">{kpi.label}</p>
                        <p className="text-2xl font-black text-slate-900 mt-1">{kpi.value}</p>
                    </div>
                ))}
            </div>

            {nextPatient && (
                <div className="bg-teal-50 border border-teal-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">Next Patient</span>
                        <h2 className="text-base font-black text-slate-900 mt-0.5">
                            {nextPatient.patient.name} · {nextPatient.treatment.name}
                        </h2>
                        <p className="text-xs text-slate-600 mt-0.5">
                            {new Date(nextPatient.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · Status: {nextPatient.status}
                        </p>
                        {nextPatient.patient.medicalAlerts && (
                            <MedicalAlertBanner variant="badge" alerts={nextPatient.patient.medicalAlerts} className="mt-1.5" />
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/doctor/patients/${nextPatient.patient.id}`} className="px-3.5 py-2 rounded-xl bg-white border border-teal-200 text-xs font-bold text-teal-800">
                            Open Chart
                        </Link>
                        <button
                            type="button"
                            onClick={() => setSchedulePatient(nextPatient.patient)}
                            className="px-3.5 py-2 rounded-xl bg-white border border-teal-300 text-xs font-bold text-teal-800 hover:bg-teal-100/50 cursor-pointer"
                        >
                            + Follow-Up
                        </button>
                        {nextPatient.status !== "IN_PROGRESS" && nextPatient.status !== "COMPLETED" && (
                            <button
                                type="button"
                                disabled={busyId === nextPatient.id}
                                onClick={() => updateStatus(nextPatient.id, "IN_PROGRESS")}
                                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                            >
                                Start Visit
                            </button>
                        )}
                        {nextPatient.status !== "COMPLETED" && (
                            <button
                                type="button"
                                disabled={busyId === nextPatient.id}
                                onClick={() => updateStatus(nextPatient.id, "COMPLETED")}
                                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                            >
                                Mark Completed
                            </button>
                        )}
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900">Today&apos;s Appointments</h3>
                    <Link href="/doctor/calendar" className="text-xs font-bold text-teal-700 hover:underline">
                        Full Calendar →
                    </Link>
                </div>
                {todayAppointments.length === 0 ? (
                    <p className="p-6 text-xs text-slate-500 text-center">No appointments scheduled for today.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {todayAppointments.map((apt) => {
                            const bookedMins = apt.endTime
                                ? Math.max(5, Math.round((new Date(apt.endTime).getTime() - new Date(apt.startTime).getTime()) / 60000))
                                : apt.treatment.durationMin;
                            return (
                            <div
                                key={apt.id}
                                className={`p-4 flex flex-wrap items-center justify-between gap-3 text-xs ${isDiabeticAlert(apt.patient.medicalAlerts) ? "border-l-4 border-l-red-600 bg-red-50/25" : ""}`}
                            >
                                <div className="space-y-1">
                                    <div className="font-bold text-slate-900">
                                        {new Date(apt.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} — {apt.patient.name}
                                    </div>
                                    <div className="text-slate-500">
                                        {apt.treatment.name} ({bookedMins} min) · <span className="font-semibold">{apt.status}</span>
                                    </div>
                                    {apt.patient.medicalAlerts && (
                                        <MedicalAlertBanner variant="badge" alerts={apt.patient.medicalAlerts} />
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <Link href={`/doctor/patients/${apt.patient.id}`} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:bg-slate-50">
                                        Patient Chart
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setSchedulePatient(apt.patient)}
                                        className="px-3 py-1.5 rounded-lg border border-teal-200 bg-white font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                                    >
                                        + Follow-Up
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setNoteApt(apt);
                                            setTreatmentDone(apt.treatment.name);
                                        }}
                                        className="px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 font-semibold text-teal-800 cursor-pointer"
                                    >
                                        + Clinical Note
                                    </button>
                                    {apt.status !== "IN_PROGRESS" && apt.status !== "COMPLETED" && (
                                        <button
                                            type="button"
                                            disabled={busyId === apt.id}
                                            onClick={() => updateStatus(apt.id, "IN_PROGRESS")}
                                            className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                                        >
                                            In Progress
                                        </button>
                                    )}
                                    {apt.status !== "COMPLETED" && (
                                        <button
                                            type="button"
                                            disabled={busyId === apt.id}
                                            onClick={() => updateStatus(apt.id, "COMPLETED")}
                                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                                        >
                                            Complete
                                        </button>
                                    )}
                                </div>
                            </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {noteApt && (
                <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
                    <form onSubmit={saveClinicalNote} className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-extrabold text-slate-900">Clinical Note — {noteApt.patient.name}</h3>
                            <button type="button" onClick={() => setNoteApt(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">Close</button>
                        </div>
                        <div>
                            <label className="font-bold text-slate-700 block mb-1">Diagnosis</label>
                            <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                        </div>
                        <div>
                            <label className="font-bold text-slate-700 block mb-1">Treatment Done *</label>
                            <input required value={treatmentDone} onChange={(e) => setTreatmentDone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                        </div>
                        <div>
                            <label className="font-bold text-slate-700 block mb-1">Remarks / Follow-up</label>
                            <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200" />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" onClick={() => setNoteApt(null)} className="px-4 py-2 rounded-lg border border-slate-200 cursor-pointer">Cancel</button>
                            <button type="submit" disabled={savingNote} className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">
                                {savingNote ? "Saving..." : "Save Note"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
            {schedulePatient && (
                <SchedulePatientSessionDialog
                    open={Boolean(schedulePatient)}
                    onOpenChange={(open) => {
                        if (!open) setSchedulePatient(null);
                    }}
                    patient={{
                        id: schedulePatient.id,
                        name: schedulePatient.name,
                        phone: schedulePatient.phone || "",
                        patientCode: schedulePatient.patientCode,
                    }}
                    lockedDoctorId={doctorId}
                    lockedDoctorName={doctorName}
                    onSuccess={() => {
                        setSchedulePatient(null);
                        router.refresh();
                    }}
                />
            )}
        </div>
    );
}
