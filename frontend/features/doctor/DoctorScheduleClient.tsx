"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/shared";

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

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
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

            <div className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Working Days</span>
                    <span className="font-bold text-slate-900 mt-1 block">{doctor.workingDays}</span>
                </div>
                <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Shift Hours</span>
                    <span className="font-bold text-slate-900 mt-1 block">{doctor.workStart} – {doctor.workEnd}</span>
                </div>
                <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Break Window</span>
                    <span className="font-bold text-slate-900 mt-1 block">
                        {doctor.breakStart && doctor.breakEnd ? `${doctor.breakStart} – ${doctor.breakEnd}` : "None configured"}
                    </span>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Request Leave</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="font-bold text-slate-700 block mb-1">Start Date *</label>
                        <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                    </div>
                    <div>
                        <label className="font-bold text-slate-700 block mb-1">End Date *</label>
                        <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                    </div>
                </div>
                <div>
                    <label className="font-bold text-slate-700 block mb-1">Reason *</label>
                    <textarea required minLength={3} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200" />
                </div>
                <button type="submit" disabled={submitting} className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer disabled:opacity-50">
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
                                        {new Date(l.startDate).toLocaleDateString()} – {new Date(l.endDate).toLocaleDateString()}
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
