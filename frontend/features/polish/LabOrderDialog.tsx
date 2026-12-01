"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import type { LabOrderRow } from "./types";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    patients: Array<{ id: string; name: string; phone: string | null }>;
    isAdmin: boolean;
    onCreated: (order: LabOrderRow) => void;
}

const CASE_TYPES = ["Crown", "Denture", "Aligner", "Other"] as const;

export default function LabOrderDialog({ open, onOpenChange, patients, isAdmin, onCreated }: Props) {
    const today = new Date().toISOString().slice(0, 10);
    const [patientId, setPatientId] = useState(patients[0]?.id || "");
    const [labName, setLabName] = useState("");
    const [workType, setWorkType] = useState<string>("Crown");
    const [toothNumbers, setToothNumbers] = useState("");
    const [sentDate, setSentDate] = useState(today);
    const [expectedDate, setExpectedDate] = useState("");
    const [status, setStatus] = useState("SENT");
    const [cost, setCost] = useState("0");
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await fetch("/api/lab-orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId,
                    labName,
                    workType,
                    toothNumbers,
                    sentDate,
                    expectedDate: expectedDate || null,
                    status,
                    ...(isAdmin ? { cost: Number(cost) || 0 } : {}),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create lab order");
            const o = data.order;
            onCreated({
                id: o.id,
                patientId: o.patientId,
                patientName: o.patient?.name || "Patient",
                patientPhone: o.patient?.phone || null,
                doctorName: o.doctor?.name || null,
                labName: o.labName,
                workType: o.workType,
                toothNumbers: o.toothNumbers,
                shade: null,
                cost: o.cost ?? null,
                status: o.status,
                sentDate: o.sentDate,
                expectedDate: o.expectedDate,
                receivedDate: o.receivedDate,
                deliveredDate: o.deliveredDate,
                notes: null,
            });
            setLabName("");
            setToothNumbers("");
            setExpectedDate("");
            setCost("0");
            onOpenChange(false);
            toast.success("Lab order recorded");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save lab order");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg bg-white">
                <DialogHeader><DialogTitle>New dental lab order</DialogTitle></DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div>
                        <Label>Patient</Label>
                        <select required value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white">
                            {patients.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}{p.phone ? ` (${p.phone})` : ""}</option>
                            ))}
                        </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <Label>Case type</Label>
                            <select value={workType} onChange={(e) => setWorkType(e.target.value)} className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white">
                                {CASE_TYPES.map((ct) => <option key={ct} value={ct}>{ct}</option>)}
                            </select>
                        </div>
                        <div><Label>Tooth numbers</Label><Input required value={toothNumbers} onChange={(e) => setToothNumbers(e.target.value)} placeholder="e.g. #16, #17" /></div>
                        <div><Label>Dental lab name</Label><Input required value={labName} onChange={(e) => setLabName(e.target.value)} placeholder="e.g. Precision Ceramics Lab" /></div>
                        <div>
                            <Label>Status</Label>
                            <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full h-9 px-2.5 rounded-md border border-slate-200 bg-white">
                                <option value="SENT">Sent</option>
                                <option value="IN_PROGRESS">In progress</option>
                                <option value="RECEIVED">Received</option>
                                <option value="DELIVERED">Delivered</option>
                            </select>
                        </div>
                        <div className="space-y-1"><Label>Sent date</Label><DatePicker value={sentDate} onChange={setSentDate} compact placeholder="Sent date" headerLabel="Sent date" className="w-full" /></div>
                        <div className="space-y-1"><Label>Expected date</Label><DatePicker value={expectedDate} onChange={setExpectedDate} compact placeholder="Expected return date" headerLabel="Expected return date" className="w-full" /></div>
                        {isAdmin && <div><Label>Lab fee (PKR)</Label><Input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} /></div>}
                    </div>
                    <DialogFooter>
                        <button type="button" onClick={() => onOpenChange(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 cursor-pointer">Cancel</button>
                        <button type="submit" disabled={saving || !patientId} className="px-4 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer disabled:opacity-50">{saving ? "Saving..." : "Save order"}</button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
