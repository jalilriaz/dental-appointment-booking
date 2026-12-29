"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/shared";
import { DatePicker } from "@/components/ui/date-picker";
import { formatKarachiDate } from "@/lib/format";

interface LeaveRow {
    id: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: string;
    createdAt: string;
}

export default function DoctorScheduleClient({
    doctor,
    initialLeaves,
}: {
    doctor: {
        name: string;
        workingDays: string;
        workStart: string;
        workEnd: string;
        breakStart: string | null;
        breakEnd: string | null;
        unavailableFrom: string | null;
        unavailableTo: string | null;
        unavailableReason: string | null;
    };
    initialLeaves: LeaveRow[];
}) {
    const [leaves, setLeaves] = useState<LeaveRow[]>(initialLeaves);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [reason, setReason] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const workingDaysList = doctor.workingDays
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!startDate || !endDate) {
            toast.error("Please select both start and end dates.");
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch("/api/doctor/schedule", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ startDate, endDate, reason }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to submit leave request");
            toast.success("Leave request submitted for admin approval.");
            setLeaves((prev) => [
                {
                    ...data.leaveRequest,
                    startDate: data.leaveRequest.startDate,
                    endDate: data.leaveRequest.endDate,
                    createdAt: data.leaveRequest.createdAt,
                },
                ...prev,
            ]);
            setStartDate("");
            setEndDate("");
            setReason("");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to submit");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="My Schedule & Leave"
                subtitle="View your assigned working hours and submit leave requests for admin approval."
            />

            <div className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">Working Days</span>
                    <div className="flex flex-wrap gap-1.5">
                        {workingDaysList.length === 0 ? (
                            <span className="font-bold text-slate-900">Not configured</span>
                        ) : (
                            workingDaysList.map((day) => (
                                <span
                                    key={day}
                                    className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/80 font-semibold text-[11px]"
                                >
                                    {day.slice(0, 3)}
                                </span>
                            ))
                        )}
                    </div>
                </div>
                <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">Shift Hours</span>
                    <span className="font-bold text-slate-900 text-sm block">
                        {doctor.workStart} – {doctor.workEnd}
                    </span>
                </div>
                <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1.5">Break Window</span>
                    <span className="font-bold text-slate-900 text-sm block">
                        {doctor.breakStart && doctor.breakEnd ? `${doctor.breakStart} – ${doctor.breakEnd}` : "None configured"}
                    </span>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Request Leave</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="font-bold text-slate-700 block mb-1">Start Date *</label>
                        <DatePicker
                            value={startDate}
                            onChange={(v) => setStartDate(v || "")}
                            compact
                            placeholder="Select start date"
                            headerLabel="Leave start date"
                            className="w-full"
                        />
                    </div>
                    <div>
                        <label className="font-bold text-slate-700 block mb-1">End Date *</label>
                        <DatePicker
                            value={endDate}
                            onChange={(v) => setEndDate(v || "")}
                            compact
                            placeholder="Select end date"
                            headerLabel="Leave end date"
                            className="w-full"
                        />
                    </div>
                </div>
                <div>
                    <label className="font-bold text-slate-700 block mb-1">Reason *</label>
                    <textarea
                        required
                        minLength={3}
                        rows={2}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Reason for leave..."
                        className="w-full p-2.5 rounded-lg border border-slate-200"
                    />
                </div>
                <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                    {submitting ? "Submitting..." : "Submit Leave Request"}
                </button>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 text-sm font-extrabold text-slate-900">
                    Leave Requests
                </div>
                {leaves.length === 0 ? (
                    <p className="p-6 text-xs text-slate-400 text-center">No leave requests submitted.</p>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {leaves.map((l) => (
                            <div key={l.id} className="p-4 flex items-center justify-between text-xs">
                                <div>
                                    <div className="font-bold text-slate-900">
                                        {formatKarachiDate(l.startDate, "medium")} – {formatKarachiDate(l.endDate, "medium")}
                                    </div>
                                    <div className="text-slate-500">{l.reason}</div>
                                </div>
                                <span
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                        l.status === "APPROVED"
                                            ? "bg-emerald-50 text-emerald-700"
                                            : l.status === "REJECTED"
                                              ? "bg-rose-50 text-rose-700"
                                              : "bg-amber-50 text-amber-700"
                                    }`}
                                >
                                    {l.status}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
