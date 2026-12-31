"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
            className="mb-4 bg-white rounded-2xl border border-[#E7E2D8] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
            <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-[#404040]">Primary Doctor:</span>
                <Select value={doctorId || "__unassigned__"} onValueChange={(v) => setDoctorId(v === "__unassigned__" ? "" : v)}>
                    <SelectTrigger size="sm" className="w-60 h-9 bg-white text-xs">
                        <SelectValue placeholder="Unassigned" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="__unassigned__" className="text-xs">Unassigned</SelectItem>
                        {doctors.map((d) => (
                            <SelectItem key={d.id} value={d.id} className="text-xs">
                                {d.name} ({d.specialty})
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <label className="flex items-center gap-1.5 text-[#525252] cursor-pointer">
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
                className="px-3.5 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold cursor-pointer disabled:opacity-50"
            >
                {saving ? "Saving..." : "Reassign Doctor"}
            </button>
        </form>
    );
}
