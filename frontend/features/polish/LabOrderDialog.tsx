"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LabOrderRow } from "./types";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    role: "ADMIN" | "STAFF" | "DOCTOR";
    patients: Array<{ id: string; name: string; phone: string | null }>;
    doctors?: Array<{ id: string; name: string }>;
    onCreated: (order: LabOrderRow) => void;
}

export default function LabOrderDialog({
    open,
    onOpenChange,
    role,
    patients,
    doctors = [],
    onCreated,
}: Props) {
    const isAdmin = role === "ADMIN";
    const isDoctor = role === "DOCTOR";

    const [patientId, setPatientId] = useState(patients[0]?.id || "");
    const [doctorId, setDoctorId] = useState("");
    const [labName, setLabName] = useState("");
    const [workType, setWorkType] = useState("");
    const [toothNumbers, setToothNumbers] = useState("");
    const [shade, setShade] = useState("");
    const [cost, setCost] = useState("0");
    const [expectedDate, setExpectedDate] = useState("");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (open && !patientId && patients[0]?.id) {
            setPatientId(patients[0].id);
        }
    }, [open, patientId, patients]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!patientId) {
            toast.error("Please select a patient");
            return;
        }
        setSaving(true);
        try {
            const res = await fetch("/api/lab-orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId,
                    doctorId: !isDoctor && doctorId ? doctorId : null,
                    labName: labName.trim(),
                    workType,
                    toothNumbers: toothNumbers || null,
                    shade: shade || null,
                    cost: isAdmin ? Number(cost) || 0 : 0,
                    expectedDate: expectedDate || null,
                    notes: notes || null,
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
                doctorId: o.doctorId || null,
                doctorName: o.doctor?.name || null,
                labName: o.labName,
                workType: o.workType,
                toothNumbers: o.toothNumbers,
                shade: o.shade,
                cost: isAdmin ? o.cost : 0,
                status: o.status,
                sentDate: o.sentDate,
                expectedDate: o.expectedDate,
                receivedDate: o.receivedDate,
                deliveredDate: o.deliveredDate,
                notes: o.notes,
            });
            setDoctorId("");
            setLabName("");
            setWorkType("");
            setToothNumbers("");
            setShade("");
            setCost("0");
            setExpectedDate("");
            setNotes("");
            onOpenChange(false);
            toast.success(isDoctor ? "Lab request sent to reception" : "Lab order recorded");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save lab order");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg bg-white">
                <DialogHeader>
                    <DialogTitle>
                        {isDoctor ? "Request dental lab work" : "New dental lab order"}
                    </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                    <div className={!isDoctor && doctors.length > 0 ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : ""}>
                        <div className="space-y-1">
                            <Label>Patient</Label>
                            <Select value={patientId || "__empty__"} onValueChange={(v) => setPatientId(v === "__empty__" ? "" : v)}>
                                <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                                    <SelectValue placeholder="Select patient" />
                                </SelectTrigger>
                                <SelectContent>
                                    {patients.length === 0 ? (
                                        <SelectItem value="__empty__" disabled className="text-xs">No patients available</SelectItem>
                                    ) : (
                                        patients.map((p) => (
                                            <SelectItem key={p.id} value={p.id} className="text-xs">
                                                {p.name}{p.phone ? ` (${p.phone})` : ""}
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        {!isDoctor && doctors.length > 0 && (
                            <div className="space-y-1">
                                <Label>Requesting doctor (optional)</Label>
                                <Select value={doctorId || "__none__"} onValueChange={(v) => setDoctorId(v === "__none__" ? "" : v)}>
                                    <SelectTrigger size="sm" className="h-9 bg-white text-xs">
                                        <SelectValue placeholder="Unassigned / clinic desk" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="__none__" className="text-xs">Unassigned / clinic desk</SelectItem>
                                        {doctors.map((d) => (
                                            <SelectItem key={d.id} value={d.id} className="text-xs">{d.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <Label>Work type</Label>
                            <Input
                                required
                                value={workType}
                                onChange={(e) => setWorkType(e.target.value)}
                                placeholder="e.g. Zirconia Crown"
                                className="mt-1"
                            />
                        </div>
                        <div>
                            <Label>{isDoctor ? "Preferred lab (optional)" : "Dental lab name"}</Label>
                            <Input
                                required={!isDoctor}
                                value={labName}
                                onChange={(e) => setLabName(e.target.value)}
                                placeholder={isDoctor ? "Optional — reception assigns" : "e.g. Precision Ceramics Lab"}
                                className="mt-1"
                            />
                        </div>
                        <div>
                            <Label>Tooth #</Label>
                            <Input
                                value={toothNumbers}
                                onChange={(e) => setToothNumbers(e.target.value)}
                                placeholder="e.g. #16, #17"
                                className="mt-1"
                            />
                        </div>
                        <div>
                            <Label>Shade</Label>
                            <Input
                                value={shade}
                                onChange={(e) => setShade(e.target.value)}
                                placeholder="e.g. A2"
                                className="mt-1"
                            />
                        </div>
                        {isAdmin && (
                            <div>
                                <Label>Lab cost (PKR)</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={cost}
                                    onChange={(e) => setCost(e.target.value)}
                                    className="mt-1"
                                />
                            </div>
                        )}
                        <div className={`space-y-1 ${!isAdmin ? "sm:col-span-2" : ""}`}>
                            <Label>Expected return date</Label>
                            <DatePicker
                                value={expectedDate}
                                onChange={setExpectedDate}
                                compact
                                placeholder="Optional date"
                                headerLabel="Expected return date"
                                className="w-full"
                            />
                        </div>
                    </div>

                    <div>
                        <Label>Clinical instructions / notes</Label>
                        <Input
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Margin notes, bite details, trial instructions..."
                            className="mt-1"
                        />
                    </div>

                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving || patients.length === 0}
                            className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {saving ? "Saving..." : isDoctor ? "Send request to reception" : "Create lab order"}
                        </button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
