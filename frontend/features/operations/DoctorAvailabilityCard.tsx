"use client";

import { useState } from "react";
import { toast } from "sonner";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import CampaignOutlined from "@mui/icons-material/CampaignOutlined";
import { ConfirmDialog } from "@/components/admin/shared";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DatePicker } from "@/components/ui/date-picker";
import { formatKarachiDate, formatKarachiTime } from "@/lib/format";
import type { AffectedAppointmentRow, DoctorAvailabilityState } from "./types";

export default function DoctorAvailabilityCard({
    initialDoctor,
    initialAffected,
}: {
    initialDoctor: DoctorAvailabilityState;
    initialAffected: AffectedAppointmentRow[];
}) {
    const [doctorId, setDoctorId] = useState(initialDoctor.id);
    const [doctors] = useState(initialDoctor.doctors);
    const [approvedLeave, setApprovedLeave] = useState(initialDoctor.approvedLeave);
    const [isActive, setIsActive] = useState(initialDoctor.isActive);
    const [fromDate, setFromDate] = useState(initialDoctor.unavailableFrom);
    const [toDate, setToDate] = useState(initialDoctor.unavailableTo);
    const [reason, setReason] = useState(initialDoctor.unavailableReason);
    const [affected, setAffected] = useState<AffectedAppointmentRow[]>(initialAffected);
    const [saving, setSaving] = useState(false);
    const [notifying, setNotifying] = useState(false);
    const [confirmNotify, setConfirmNotify] = useState(false);

    const handleDoctorChange = async (id: string) => {
        setSaving(true);
        try {
            const res = await fetch(`/api/doctor-availability?doctorId=${encodeURIComponent(id)}`);
            const data = await res.json();
            if (!res.ok || !data.doctor) throw new Error(data.error || "Failed to load availability");
            setDoctorId(id);
            setIsActive(data.doctor.isActive);
            setFromDate(data.doctor.unavailableFrom);
            setToDate(data.doctor.unavailableTo);
            setReason(data.doctor.unavailableReason);
            setApprovedLeave(data.doctor.approvedLeave);
            setAffected(data.affectedAppointments || []);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to load availability");
        } finally {
            setSaving(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await fetch("/api/doctor-availability", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    doctorId,
                    isActive,
                    unavailableFrom: fromDate || null,
                    unavailableTo: toDate || null,
                    unavailableReason: reason || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to update availability");
            setAffected(data.affectedAppointments || []);
            toast.success("Doctor availability updated across all booking channels");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save availability");
        } finally {
            setSaving(false);
        }
    };

    const handleNotifyAll = async () => {
        setNotifying(true);
        try {
            const res = await fetch(`/api/doctor-availability?doctorId=${encodeURIComponent(doctorId)}`, { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Notification dispatch failed");
            toast.success(`Processed ${data.total} notice(s): ${data.sent} sent, ${data.failed} failed, ${data.skipped} skipped`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Notification dispatch failed");
        } finally {
            setNotifying(false);
            setConfirmNotify(false);
        }
    };

    return (
        <section id="doctor-leave" className="rounded-3xl border border-[#E7E2D8] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE3] pb-4">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] flex items-center justify-center">
                        <EventBusyOutlined sx={{ fontSize: 20 }} />
                    </div>
                    <div>
                        <h2 className="text-base font-bold text-[#111111]">Doctor availability &amp; planned leave</h2>
                        <p className="text-xs text-[#666666]">
                            Blocks walk-in and staff booking slots when inactive or during leave dates.
                        </p>
                    </div>
                </div>
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#404040] cursor-pointer">
                    <Switch checked={isActive} onCheckedChange={setIsActive} />
                    <span>{isActive ? "Accepting appointments" : "Doctor marked inactive (all slots blocked)"}</span>
                </label>
            </div>

            {doctors.length > 1 && (
                <label className="block space-y-1 text-xs max-w-xs">
                    <span className="font-semibold text-[#404040]">Doctor</span>
                    <select
                        value={doctorId}
                        onChange={(e) => handleDoctorChange(e.target.value)}
                        disabled={saving}
                        className="w-full h-9 px-2.5 rounded-lg border border-[#E7E2D8] bg-white text-[#111111]"
                    >
                        {doctors.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                    </select>
                </label>
            )}

            {approvedLeave.length > 0 && (
                <p className="text-xs text-[#525252]">
                    <span className="font-semibold">Approved leave requests:</span>{" "}
                    {approvedLeave.map((l) => `${formatKarachiDate(`${l.from}T12:00:00+05:00`, "medium")} to ${formatKarachiDate(`${l.to}T12:00:00+05:00`, "medium")}`).join(", ")}
                </p>
            )}

            <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs">
                <div className="sm:col-span-3 space-y-1">
                    <Label>Unavailable from</Label>
                    <DatePicker value={fromDate} onChange={setFromDate} compact placeholder="Start date" headerLabel="Leave start date" className="w-full" />
                </div>
                <div className="sm:col-span-3 space-y-1">
                    <Label>Unavailable to</Label>
                    <DatePicker value={toDate} onChange={setToDate} compact placeholder="End date" headerLabel="Leave end date" className="w-full" />
                </div>
                <div className="sm:col-span-4">
                    <Label>Reason shown internally / leave note</Label>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Surgical conference / Annual leave" />
                </div>
                <div className="sm:col-span-2">
                    <button type="submit" disabled={saving} className="w-full h-9 px-3 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50">
                        {saving ? "Saving..." : "Save leave"}
                    </button>
                </div>
            </form>

            <div className="rounded-2xl border border-[#E7E2D8] bg-[#FAFAF9]/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p className="text-xs font-bold text-[#111111]">Affected upcoming appointments ({affected.length})</p>
                        <p className="text-[11px] text-[#666666]">Scheduled or rescheduled visits overlapping the leave range or inactive status.</p>
                    </div>
                    {affected.length > 0 && (
                        <button type="button" onClick={() => setConfirmNotify(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer">
                            <CampaignOutlined sx={{ fontSize: 15 }} /> Notify patients
                        </button>
                    )}
                </div>
                {affected.length === 0 ? (
                    <p className="text-xs text-[#666666] py-2">No upcoming appointments overlap the selected unavailability window.</p>
                ) : (
                    <div className="divide-y divide-[#E7E2D8] bg-white rounded-xl border border-[#E7E2D8] overflow-hidden text-xs">
                        {affected.map((apt) => (
                            <div key={apt.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                <div><span className="font-semibold text-[#111111]">{apt.patientName}</span><span className="text-[#666666] ml-2">{apt.treatmentName}</span></div>
                                <div className="text-[#525252] font-medium">{formatKarachiDate(apt.startTime, "short")} · {formatKarachiTime(apt.startTime)}{apt.patientPhone ? ` · ${apt.patientPhone}` : " · No phone"}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <ConfirmDialog
                open={confirmNotify}
                onOpenChange={setConfirmNotify}
                title={`Notify ${affected.length} affected patient(s)?`}
                description="Sends the doctor-leave rescheduling notice using your configured template and records each attempt in Notification Log and AuditLog."
                confirmLabel="Send notices"
                loading={notifying}
                onConfirm={handleNotifyAll}
            />
        </section>
    );
}
