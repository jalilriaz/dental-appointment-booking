"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface DoctorOption {
    id: string;
    name: string;
    specialty: string;
}

export default function ReassignDoctorBar({
    patientId,
    currentDoctorId,
    doctors,
}: {
    patientId: string;
    currentDoctorId: string | null;
    doctors: DoctorOption[];
}) {
    const router = useRouter();
    const [doctorId, setDoctorId] = useState(currentDoctorId || "");
    const [reassignUpcoming, setReassignUpcoming] = useState(false);
    const [saving, setSaving] = useState(false);

    async function handleReassign(e: React.FormEvent) {
        e.preventDefault();
        if (!doctorId) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/admin/patients/${patientId}/reassign-doctor`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    doctorId,
                    reassignUpcomingAppointments: reassignUpcoming,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to reassign doctor");
            toast.success(`Primary doctor updated to ${data.doctorName}.`);
            router.refresh();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Reassignment failed");
        } finally {
            setSaving(false);
        }
    }

    return (
        <form
            onSubmit={handleReassign}
            className="mb-4 bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
            <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-slate-700">Primary Doctor:</span>
                <select
                    value={doctorId}
                    onChange={(e) => setDoctorId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-800"
                >
                    <option value="">Unassigned</option>
                    {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                            {d.name} ({d.specialty})
                        </option>
                    ))}
                </select>
                <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={reassignUpcoming}
                        onChange={(e) => setReassignUpcoming(e.target.checked)}
                    />
                    <span>Also reassign upcoming appointments</span>
                </label>
            </div>
            <button
                type="submit"
                disabled={saving || !doctorId}
                className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer disabled:opacity-50"
            >
                {saving ? "Saving..." : "Reassign Doctor"}
            </button>
        </form>
    );
}
