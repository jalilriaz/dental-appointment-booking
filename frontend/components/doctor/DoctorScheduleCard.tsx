"use client";

import { useState } from "react";
import { toast } from "sonner";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatKarachiDate, formatKarachiTime } from "@/lib/format";

interface ScheduleData {
    doctor: {
        name: string;
        workDayStart: string;
        workDayEnd: string;
        weeklyWorkingDays: string;
        isActive: boolean;
        unavailableFrom: string;
        unavailableTo: string;
        unavailableReason: string;
    };
    affectedCount: number;
    affectedAppointments: Array<{ id: string; startTime: string; patient: { name: string } | null; treatment: { name: string } }>;
}

export default function DoctorScheduleCard({ initial }: { initial: ScheduleData }) {
    const [isActive, setIsActive] = useState(initial.doctor.isActive);
    const [fromDate, setFromDate] = useState(initial.doctor.unavailableFrom);
    const [toDate, setToDate] = useState(initial.doctor.unavailableTo);
    const [reason, setReason] = useState(initial.doctor.unavailableReason);
    const [affected, setAffected] = useState(initial.affectedAppointments);
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch("/api/doctor/schedule", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive, unavailableFrom: fromDate || null, unavailableTo: toDate || null, unavailableReason: reason || null }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save schedule");
            setAffected(data.affectedAppointments || []);
            toast.success("Schedule and leave updated");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save schedule");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5 shadow-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <p className="font-bold text-slate-800">Working Hours: {initial.doctor.workDayStart} – {initial.doctor.workDayEnd}</p>
                <p className="text-slate-600">Days: {initial.doctor.weeklyWorkingDays}</p>
            </div>

            <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                <div>
                    <p className="text-xs font-bold text-slate-800">Accepting appointments</p>
                    <p className="text-[11px] text-slate-500">Turn off to mark yourself on immediate indefinite leave.</p>
                </div>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1"><Label>Leave from</Label><DatePicker value={fromDate} onChange={setFromDate} compact placeholder="Start date" className="w-full" /></div>
                <div className="space-y-1"><Label>Leave until</Label><DatePicker value={toDate} onChange={setToDate} compact placeholder="End date" className="w-full" /></div>
                <div className="space-y-1"><Label>Reason</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Conference, annual leave" /></div>
            </div>

            {affected.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5 text-xs text-amber-900">
                    <p className="font-bold flex items-center gap-1.5"><WarningAmberOutlined sx={{ fontSize: 16 }} /> {affected.length} upcoming appointment(s) fall within these leave dates:</p>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                        {affected.slice(0, 6).map((a) => (
                            <li key={a.id}>{formatKarachiDate(a.startTime, "short")} {formatKarachiTime(a.startTime)} — {a.patient?.name || "Patient"} ({a.treatment.name})</li>
                        ))}
                    </ul>
                </div>
            )}

            <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setFromDate(""); setToDate(""); setReason(""); }} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">Clear leave</button>
                <button type="button" disabled={saving} onClick={handleSave} className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">{saving ? "Saving..." : "Save schedule"}</button>
            </div>
        </div>
    );
}
