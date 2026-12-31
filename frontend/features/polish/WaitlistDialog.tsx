"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getKarachiDateKey } from "@/lib/format";
import type { WaitlistRow } from "./types";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    treatments: Array<{ id: string; name: string }>;
    onCreated: (entry: WaitlistRow) => void;
}

export default function WaitlistDialog({ open, onOpenChange, treatments, onCreated }: Props) {
    const [patientName, setPatientName] = useState("");
    const [patientPhone, setPatientPhone] = useState("");
    const [treatmentId, setTreatmentId] = useState("");
    const [preferredDate, setPreferredDate] = useState(getKarachiDateKey(new Date()));
    const [preferredTimeSlot, setPreferredTimeSlot] = useState("Afternoon (3 PM - 6 PM)");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await fetch("/api/waitlist", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientName,
                    patientPhone,
                    treatmentId: treatmentId || null,
                    preferredDate,
                    preferredTimeSlot: preferredTimeSlot || null,
                    notes: notes || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to add waitlist entry");
            const eRow = data.entry;
            onCreated({
                id: eRow.id,
                patientId: eRow.patientId,
                patientName: eRow.patientName,
                patientPhone: eRow.patientPhone,
                treatmentId: eRow.treatmentId,
                treatmentName: eRow.treatment?.name || null,
                preferredDate: eRow.preferredDate,
                preferredTimeSlot: eRow.preferredTimeSlot,
                status: eRow.status,
                notes: eRow.notes,
                notifiedAt: eRow.notifiedAt,
            });
            setPatientName("");
            setPatientPhone("");
            setNotes("");
            onOpenChange(false);
            toast.success("Patient added to cancellation waitlist");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save waitlist entry");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md bg-white">
                <DialogHeader><DialogTitle>Add patient to waitlist</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div><Label>Patient name</Label><Input required value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="e.g. Usman Tariq" /></div>
                    <div><Label>Phone / WhatsApp</Label><Input required value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} placeholder="0300 1234567" /></div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1"><Label>Preferred date</Label><DatePicker value={preferredDate} onChange={(v) => v && setPreferredDate(v)} compact allowClear={false} headerLabel="Preferred date" className="w-full" /></div>
                        <div><Label>Preferred window</Label><Input value={preferredTimeSlot} onChange={(e) => setPreferredTimeSlot(e.target.value)} /></div>
                    </div>
                    <div className="space-y-1">
                        <Label>Treatment (optional)</Label>
                        <Select value={treatmentId || "__any__"} onValueChange={(v) => setTreatmentId(v === "__any__" ? "" : v)}>
                            <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                                <SelectValue placeholder="Any dental procedure" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="__any__" className="text-xs">Any dental procedure</SelectItem>
                                {treatments.map((t) => (
                                    <SelectItem key={t.id} value={t.id} className="text-xs">{t.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div><Label>Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Urgent / flexible timing" /></div>
                    <DialogFooter>
                        <button type="button" onClick={() => onOpenChange(false)} className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer">Cancel</button>
                        <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50">{saving ? "Saving..." : "Add to waitlist"}</button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
