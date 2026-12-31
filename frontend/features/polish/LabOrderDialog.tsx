"use client";

import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import SearchOutlined from "@mui/icons-material/SearchOutlined";
import CheckCircleOutlined from "@mui/icons-material/CheckCircleOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import KeyboardArrowDownOutlined from "@mui/icons-material/KeyboardArrowDownOutlined";
import KeyboardArrowUpOutlined from "@mui/icons-material/KeyboardArrowUpOutlined";
import AutoAwesomeOutlined from "@mui/icons-material/AutoAwesomeOutlined";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getKarachiDateKey } from "@/lib/format";
import type { LabOrderRow, LabPatientOption } from "./types";

const WORK_TYPE_PRESETS = [
    { label: "Zirconia Crown", match: ["rct", "root canal", "crown", "implant"] },
    { label: "Implant Crown + Abutment", match: ["implant"] },
    { label: "PFM Crown", match: ["rct", "root canal", "crown"] },
    { label: "E-Max Porcelain Veneer", match: ["veneer", "lumineer"] },
    { label: "3-Unit Zirconia Bridge", match: ["extract", "implant", "bridge"] },
    { label: "Clear Aligner / Retainer", match: ["braces", "aligner"] },
    { label: "Night Guard / Occlusal Splint", match: [] },
    { label: "Acrylic / Flexible Denture", match: ["extract", "denture"] },
];

const VITA_SHADES = ["A1", "A2", "A3", "A3.5", "B1", "B2", "C1", "D2", "BL1", "BL2"];

const UPPER_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
const UPPER_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];
const LOWER_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];

const UNASSIGNED_LAB = "To be assigned by desk";

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    role: "ADMIN" | "STAFF" | "DOCTOR";
    patients: LabPatientOption[];
    doctors?: Array<{ id: string; name: string }>;
    lockedPatientId?: string;
    editOrder?: LabOrderRow | null;
    onCreated: (order: LabOrderRow) => void;
    onUpdated?: (order: LabOrderRow) => void;
}

function parseTeethSet(raw: string): Set<number> {
    const set = new Set<number>();
    const matches = raw.match(/\d{2}/g) || [];
    for (const m of matches) {
        const num = Number(m);
        if (
            UPPER_RIGHT.includes(num) ||
            UPPER_LEFT.includes(num) ||
            LOWER_RIGHT.includes(num) ||
            LOWER_LEFT.includes(num)
        ) {
            set.add(num);
        }
    }
    return set;
}

export default function LabOrderDialog({
    open,
    onOpenChange,
    role,
    patients,
    doctors = [],
    lockedPatientId,
    editOrder = null,
    onCreated,
    onUpdated,
}: Props) {
    const isDoctor = role === "DOCTOR";
    const isEditMode = Boolean(editOrder);

    const [patientId, setPatientId] = useState(lockedPatientId || "");
    const [pickerOpen, setPickerOpen] = useState(false);
    const [patientSearch, setPatientSearch] = useState("");
    const [patientScopeFilter, setPatientScopeFilter] = useState<"ALL" | "LAB_ONLY">("ALL");

    const [doctorId, setDoctorId] = useState("");
    const [labName, setLabName] = useState("");
    const [workType, setWorkType] = useState("");
    const [useCustomWorkType, setUseCustomWorkType] = useState(false);
    const [toothNumbers, setToothNumbers] = useState("");
    const [showToothPicker, setShowToothPicker] = useState(false);
    const [shade, setShade] = useState("");
    const [cost, setCost] = useState("");
    const [sentDate, setSentDate] = useState("");
    const [expectedDate, setExpectedDate] = useState("");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;

        if (editOrder) {
            setPatientId(editOrder.patientId);
            setDoctorId(editOrder.doctorId || "");
            setLabName(editOrder.labName === UNASSIGNED_LAB ? "" : editOrder.labName);
            setWorkType(editOrder.workType);
            const matchesPreset = WORK_TYPE_PRESETS.some(
                (p) => p.label.toLowerCase() === editOrder.workType.trim().toLowerCase()
            );
            setUseCustomWorkType(!matchesPreset && editOrder.workType.trim().length > 0);
            setToothNumbers(editOrder.toothNumbers || "");
            setShade(editOrder.shade || "");
            setCost(editOrder.cost > 0 ? String(editOrder.cost) : "");
            setSentDate(editOrder.sentDate ? editOrder.sentDate.slice(0, 10) : getKarachiDateKey(new Date()));
            setExpectedDate(editOrder.expectedDate ? editOrder.expectedDate.slice(0, 10) : "");
            setNotes(editOrder.notes || "");
            setPickerOpen(false);
            setShowToothPicker(false);
            return;
        }

        if (lockedPatientId) {
            setPatientId(lockedPatientId);
            setPickerOpen(false);
        } else {
            const firstEligible = patients.find((p) => p.isLabEligible);
            setPatientId(firstEligible?.id || patients[0]?.id || "");
            setPickerOpen(false);
        }

        setPatientSearch("");
        setPatientScopeFilter("ALL");
        setDoctorId("");
        setLabName("");
        setWorkType("");
        setUseCustomWorkType(false);
        setToothNumbers("");
        setShowToothPicker(false);
        setShade("");
        setCost("");
        setSentDate(getKarachiDateKey(new Date()));
        setExpectedDate("");
        setNotes("");
    }, [open, editOrder, lockedPatientId, patients]);

    const selectedPatient = useMemo(
        () => patients.find((p) => p.id === patientId) || null,
        [patients, patientId]
    );

    const labEligibleCount = useMemo(
        () => patients.filter((p) => p.isLabEligible).length,
        [patients]
    );

    const filteredPatients = useMemo(() => {
        const q = patientSearch.trim().toLowerCase();
        return patients.filter((p) => {
            if (patientScopeFilter === "LAB_ONLY" && !p.isLabEligible) return false;
            if (!q) return true;
            return (
                p.name.toLowerCase().includes(q) ||
                (p.phone || "").toLowerCase().includes(q) ||
                (p.patientCode ? String(p.patientCode).includes(q.replace("#", "")) : false) ||
                (p.activeTreatmentSummary || "").toLowerCase().includes(q)
            );
        });
    }, [patients, patientSearch, patientScopeFilter]);

    const groupedPatients = useMemo(() => {
        const labCases = filteredPatients.filter((p) => p.isLabEligible);
        const others = filteredPatients.filter((p) => !p.isLabEligible);
        return { labCases, others };
    }, [filteredPatients]);

    const recommendedWorkTypes = useMemo(() => {
        const summary = (selectedPatient?.latestTreatmentName || selectedPatient?.activeTreatmentSummary || "").toLowerCase();
        if (!summary) return new Set<string>();
        const rec = new Set<string>();
        for (const preset of WORK_TYPE_PRESETS) {
            if (preset.match.some((kw) => summary.includes(kw))) {
                rec.add(preset.label);
            }
        }
        return rec;
    }, [selectedPatient]);

    const selectedTeethSet = useMemo(() => parseTeethSet(toothNumbers), [toothNumbers]);

    const toggleToothNumber = (fdi: number) => {
        const next = new Set(selectedTeethSet);
        if (next.has(fdi)) {
            next.delete(fdi);
        } else {
            next.add(fdi);
        }
        const formatted = Array.from(next)
            .sort((a, b) => a - b)
            .map((n) => `#${n}`)
            .join(", ");
        setToothNumbers(formatted);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!patientId) {
            toast.error("Please select a patient");
            return;
        }
        if (workType.trim().length < 2) {
            toast.error("Please select or enter the dental lab work type");
            return;
        }

        setSaving(true);
        try {
            const normalizedCost = cost.trim() === "" ? 0 : Math.max(0, Math.round(Number(cost) || 0));

            if (isEditMode && editOrder) {
                const canUpdateVendor =
                    role === "ADMIN" ||
                    editOrder.status === "REQUESTED" ||
                    editOrder.labName === UNASSIGNED_LAB;
                const payload: Record<string, unknown> = {
                    workType: workType.trim(),
                    toothNumbers: toothNumbers.trim() || null,
                    shade: shade.trim() || null,
                    sentDate: !isDoctor && sentDate ? sentDate : undefined,
                    expectedDate: expectedDate || null,
                    notes: notes.trim() || null,
                    ...(!isDoctor ? { cost: normalizedCost } : {}),
                };
                if (canUpdateVendor && labName.trim().length >= 2) {
                    payload.labName = labName.trim();
                }

                const res = await fetch(`/api/lab-orders/${editOrder.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Failed to update lab order");
                const o = data.order;
                const updatedRow: LabOrderRow = {
                    ...editOrder,
                    labName: o.labName ?? editOrder.labName,
                    workType: o.workType ?? workType.trim(),
                    toothNumbers: o.toothNumbers ?? (toothNumbers.trim() || null),
                    shade: o.shade ?? (shade.trim() || null),
                    cost: o.cost ?? normalizedCost,
                    sentDate: o.sentDate ?? editOrder.sentDate,
                    expectedDate: o.expectedDate ?? (expectedDate || null),
                    notes: o.notes ?? (notes.trim() || null),
                };
                onUpdated?.(updatedRow);
                onOpenChange(false);
                toast.success("Lab order specifications updated");
                return;
            }

            const res = await fetch("/api/lab-orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId,
                    doctorId: !isDoctor && doctorId ? doctorId : null,
                    appointmentId: selectedPatient?.latestAppointmentId || null,
                    labName: labName.trim(),
                    workType: workType.trim(),
                    toothNumbers: toothNumbers.trim() || null,
                    shade: shade.trim() || null,
                    cost: isDoctor ? 0 : normalizedCost,
                    sentDate: !isDoctor && sentDate ? sentDate : null,
                    expectedDate: expectedDate || null,
                    notes: notes.trim() || null,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create lab order");
            const o = data.order;
            onCreated({
                id: o.id,
                patientId: o.patientId,
                patientName: o.patient?.name || selectedPatient?.name || "Patient",
                patientPhone: o.patient?.phone || selectedPatient?.phone || null,
                patientCode: o.patient?.patientCode ?? selectedPatient?.patientCode ?? null,
                doctorId: o.doctorId || null,
                doctorName: o.doctor?.name || null,
                appointmentId: o.appointmentId || selectedPatient?.latestAppointmentId || null,
                linkedTreatmentName:
                    o.appointment?.treatment?.name || selectedPatient?.latestTreatmentName || null,
                labName: o.labName,
                workType: o.workType,
                toothNumbers: o.toothNumbers,
                shade: o.shade,
                cost: o.cost ?? normalizedCost,
                status: o.status,
                sentDate: o.sentDate,
                expectedDate: o.expectedDate,
                receivedDate: o.receivedDate,
                deliveredDate: o.deliveredDate,
                notes: o.notes,
            });
            onOpenChange(false);
            toast.success(isDoctor ? "Lab request sent to reception desk" : "Lab order created");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save lab order");
        } finally {
            setSaving(false);
        }
    };

    const renderPatientRow = (p: LabPatientOption) => {
        const isSelected = p.id === patientId;
        return (
            <button
                key={p.id}
                type="button"
                onClick={() => {
                    setPatientId(p.id);
                    setPickerOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                        ? "bg-[#FFFDF2] border border-[#EADBC1] text-[#111111]"
                        : "hover:bg-[#FAFAF9] border border-transparent text-[#262626]"
                }`}
            >
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-xs text-[#111111] truncate">{p.name}</span>
                        {p.patientCode && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#F5F3EE] text-[#404040] border border-[#E7E2D8]">
                                #{p.patientCode}
                            </span>
                        )}
                        {p.phone && (
                            <span className="text-[11px] text-[#666666] font-medium">{p.phone}</span>
                        )}
                    </div>
                    {p.activeTreatmentSummary && (
                        <div className="mt-1 flex items-center gap-1">
                            <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                    p.isLabEligible
                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                        : "bg-[#F5F3EE] text-[#525252] border-[#E7E2D8]"
                                }`}
                            >
                                {p.isLabEligible && <BiotechOutlined sx={{ fontSize: 11 }} />}
                                <span>{p.activeTreatmentSummary}</span>
                            </span>
                        </div>
                    )}
                </div>
                {isSelected && (
                    <CheckCircleOutlined sx={{ fontSize: 16 }} className="text-[#8A5E00] shrink-0" />
                )}
            </button>
        );
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl bg-white p-0 max-h-[92vh] flex flex-col overflow-hidden border-[#E7E2D8]">
                <div className="px-6 pt-5 pb-3.5 border-b border-[#E7E2D8] shrink-0">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-black text-[#111111]">
                            <span className="size-8 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] inline-flex items-center justify-center">
                                <BiotechOutlined sx={{ fontSize: 18 }} />
                            </span>
                            <span>
                                {isEditMode
                                    ? "Edit dental lab specification"
                                    : isDoctor
                                      ? "Request dental lab work"
                                      : "New dental lab order"}
                            </span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-[#666666]">
                            {isDoctor
                                ? "Select your patient, choose prosthetic specifications, and send directly to reception for lab dispatch."
                                : "Record prosthetic work specifications, lab vendor, and expected delivery date."}
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
                    {/* ─── 1. Smart Searchable Patient Selector ─── */}
                    <div className={!isDoctor && doctors.length > 0 && !isEditMode ? "grid grid-cols-1 sm:grid-cols-5 gap-3" : ""}>
                        <div className={!isDoctor && doctors.length > 0 && !isEditMode ? "sm:col-span-3 space-y-1.5" : "space-y-1.5"}>
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold text-[#262626]">Patient</Label>
                                {!lockedPatientId && !isEditMode && patients.length > 0 && (
                                    <span className="text-[10px] font-semibold text-[#666666]">
                                        {patients.length} {patients.length === 1 ? "patient" : "patients"} ·{" "}
                                        <span className="text-[#8A5E00] font-bold">{labEligibleCount} lab-active</span>
                                    </span>
                                )}
                            </div>

                            {lockedPatientId || isEditMode ? (
                                <div className="px-3.5 py-2.5 rounded-xl border border-[#EADBC1] bg-[#FFFDF2] flex items-center justify-between gap-2">
                                    <div>
                                        <p className="font-bold text-xs text-[#111111]">
                                            {editOrder?.patientName || selectedPatient?.name || "Selected Patient"}
                                            {(editOrder?.patientCode || selectedPatient?.patientCode) && (
                                                <span className="ml-1.5 font-mono text-[10px] text-[#8A5E00] bg-white px-1.5 py-0.5 rounded border border-[#EADBC1]">
                                                    #{editOrder?.patientCode || selectedPatient?.patientCode}
                                                </span>
                                            )}
                                        </p>
                                        {(editOrder?.patientPhone || selectedPatient?.phone) && (
                                            <p className="text-[11px] text-[#666666]">
                                                {editOrder?.patientPhone || selectedPatient?.phone}
                                            </p>
                                        )}
                                    </div>
                                    {selectedPatient?.activeTreatmentSummary && (
                                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                                            {selectedPatient.activeTreatmentSummary}
                                        </span>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setPickerOpen((v) => !v)}
                                        className="w-full min-h-10 px-3.5 py-2 rounded-xl border border-[#D6D0C4] hover:border-[#CA8A04] bg-white flex items-center justify-between gap-2 text-left transition-colors cursor-pointer shadow-2xs"
                                    >
                                        {selectedPatient ? (
                                            <div className="min-w-0 flex items-center gap-2 flex-wrap">
                                                <span className="font-bold text-xs text-[#111111]">
                                                    {selectedPatient.name}
                                                </span>
                                                {selectedPatient.patientCode && (
                                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#F5F3EE] text-[#404040] border border-[#E7E2D8]">
                                                        #{selectedPatient.patientCode}
                                                    </span>
                                                )}
                                                {selectedPatient.phone && (
                                                    <span className="text-[11px] text-[#666666]">
                                                        {selectedPatient.phone}
                                                    </span>
                                                )}
                                                {selectedPatient.activeTreatmentSummary && (
                                                    <span
                                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                                            selectedPatient.isLabEligible
                                                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                                : "bg-[#F5F3EE] text-[#525252] border-[#E7E2D8]"
                                                        }`}
                                                    >
                                                        {selectedPatient.activeTreatmentSummary}
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="text-[#737373] font-medium">
                                                Search or select a patient...
                                            </span>
                                        )}
                                        {pickerOpen ? (
                                            <KeyboardArrowUpOutlined sx={{ fontSize: 18 }} className="text-[#666666] shrink-0" />
                                        ) : (
                                            <KeyboardArrowDownOutlined sx={{ fontSize: 18 }} className="text-[#666666] shrink-0" />
                                        )}
                                    </button>

                                    {pickerOpen && (
                                        <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-lg p-2.5 space-y-2">
                                            {/* Search + Quick Scope Filter */}
                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                                <div className="relative flex-1">
                                                    <SearchOutlined
                                                        sx={{ fontSize: 15 }}
                                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]"
                                                    />
                                                    <Input
                                                        value={patientSearch}
                                                        onChange={(e) => setPatientSearch(e.target.value)}
                                                        placeholder="Search name, #code, phone, or treatment..."
                                                        className="pl-8 h-8 text-xs bg-[#FAFAF9]/70 border-[#E7E2D8]"
                                                        autoFocus
                                                    />
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPatientScopeFilter("ALL")}
                                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                                                            patientScopeFilter === "ALL"
                                                                ? "bg-[#0A0A0A] text-[#FFD700]"
                                                                : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]"
                                                        }`}
                                                    >
                                                        All ({patients.length})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPatientScopeFilter("LAB_ONLY")}
                                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                                                            patientScopeFilter === "LAB_ONLY"
                                                                ? "bg-[#0A0A0A] text-[#FFD700]"
                                                                : "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                                                        }`}
                                                    >
                                                        Lab Cases ({labEligibleCount})
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Scrollable Grouped Results */}
                                            <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
                                                {filteredPatients.length === 0 ? (
                                                    <p className="py-6 text-center text-xs text-[#666666]">
                                                        No matching patients found.
                                                    </p>
                                                ) : (
                                                    <>
                                                        {groupedPatients.labCases.length > 0 && (
                                                            <div className="space-y-1">
                                                                <p className="px-2 text-[10px] font-black uppercase tracking-wider text-[#8A5E00]">
                                                                    Active Prosthetic / Implant / Ortho Cases ({groupedPatients.labCases.length})
                                                                </p>
                                                                {groupedPatients.labCases.map(renderPatientRow)}
                                                            </div>
                                                        )}
                                                        {groupedPatients.others.length > 0 && (
                                                            <div className="space-y-1 pt-1">
                                                                <p className="px-2 text-[10px] font-black uppercase tracking-wider text-[#737373]">
                                                                    Other Patients ({groupedPatients.others.length})
                                                                </p>
                                                                {groupedPatients.others.map(renderPatientRow)}
                                                            </div>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {!isDoctor && doctors.length > 0 && !isEditMode && (
                            <div className="sm:col-span-2 space-y-1.5">
                                <Label className="text-xs font-bold text-[#262626]">Requesting doctor</Label>
                                <Select value={doctorId || "__none__"} onValueChange={(v) => setDoctorId(v === "__none__" ? "" : v)}>
                                    <SelectTrigger size="sm" className="h-10 bg-white text-xs">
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

                    {/* ─── 2. Work Type Dropdown + Optional Custom Input ─── */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-[#262626]">
                                Work type <span className="text-rose-500">*</span>
                            </Label>
                            {recommendedWorkTypes.size > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#8A5E00]">
                                    <AutoAwesomeOutlined sx={{ fontSize: 12 }} />
                                    <span>Recommended for {selectedPatient?.latestTreatmentName}</span>
                                </span>
                            )}
                        </div>
                        <Select
                            value={
                                useCustomWorkType
                                    ? "__custom__"
                                    : WORK_TYPE_PRESETS.find((p) => p.label.toLowerCase() === workType.trim().toLowerCase())
                                          ?.label || ""
                            }
                            onValueChange={(val) => {
                                if (val === "__custom__") {
                                    setUseCustomWorkType(true);
                                    if (WORK_TYPE_PRESETS.some((p) => p.label.toLowerCase() === workType.trim().toLowerCase())) {
                                        setWorkType("");
                                    }
                                } else {
                                    setUseCustomWorkType(false);
                                    setWorkType(val);
                                }
                            }}
                        >
                            <SelectTrigger size="sm" className="h-9 bg-white text-xs border-[#D6D0C4]">
                                <SelectValue placeholder="Select prosthetic work type..." />
                            </SelectTrigger>
                            <SelectContent>
                                {WORK_TYPE_PRESETS.map((preset) => {
                                    const isRecommended = recommendedWorkTypes.has(preset.label);
                                    return (
                                        <SelectItem key={preset.label} value={preset.label} className="text-xs">
                                            {preset.label}
                                            {isRecommended ? " ★ Recommended" : ""}
                                        </SelectItem>
                                    );
                                })}
                                <SelectItem value="__custom__" className="text-xs font-semibold text-[#8A5E00]">
                                    Other / Custom work type...
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        {useCustomWorkType && (
                            <Input
                                required
                                value={workType}
                                onChange={(e) => setWorkType(e.target.value)}
                                placeholder="Enter custom prosthetic work type..."
                                className="h-9 text-xs bg-white border-[#D6D0C4]"
                            />
                        )}
                    </div>

                    {/* ─── 3. Tooth # (with Quick FDI Selector) & VITA Shade ─── */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-bold text-[#262626]">Tooth # (FDI)</Label>
                                <button
                                    type="button"
                                    onClick={() => setShowToothPicker((v) => !v)}
                                    className="text-[11px] font-bold text-[#8A5E00] hover:text-[#111111] underline cursor-pointer"
                                >
                                    {showToothPicker ? "Hide tooth chart" : "Pick from tooth chart"}
                                </button>
                            </div>
                            <Input
                                value={toothNumbers}
                                onChange={(e) => setToothNumbers(e.target.value)}
                                placeholder="e.g. #16, #17 or Upper Arch"
                                className="h-9 text-xs bg-white border-[#D6D0C4]"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#262626]">Shade (VITA / Bleach)</Label>
                            <Input
                                value={shade}
                                onChange={(e) => setShade(e.target.value)}
                                placeholder="e.g. A2, B1, BL2"
                                className="h-9 text-xs bg-white border-[#D6D0C4]"
                            />
                            <div className="flex flex-wrap gap-1 pt-0.5">
                                {VITA_SHADES.map((s) => {
                                    const active = shade.trim().toUpperCase() === s;
                                    return (
                                        <button
                                            key={s}
                                            type="button"
                                            onClick={() => setShade(active ? "" : s)}
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                                                active
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#CA8A04]"
                                                    : "bg-[#FAFAF9] text-[#525252] border-[#E7E2D8] hover:bg-[#F5F3EE]"
                                            }`}
                                        >
                                            {s}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Collapsible Quick FDI Tooth Chart */}
                    {showToothPicker && (
                        <div className="rounded-2xl border border-[#E7E2D8] bg-[#FAFAF9] p-3 space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-wider text-[#525252]">
                                    Tap teeth to toggle FDI numbers
                                </span>
                                {toothNumbers && (
                                    <button
                                        type="button"
                                        onClick={() => setToothNumbers("")}
                                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                                    >
                                        Clear teeth
                                    </button>
                                )}
                            </div>
                            <div className="space-y-1.5 overflow-x-auto">
                                <div className="flex items-center justify-center gap-1 min-w-[440px]">
                                    {UPPER_RIGHT.map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => toggleToothNumber(n)}
                                            className={`size-6 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                                selectedTeethSet.has(n)
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#FFD700]/50"
                                                    : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04]"
                                            }`}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <span className="w-2 text-center text-slate-300 font-bold">|</span>
                                    {UPPER_LEFT.map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => toggleToothNumber(n)}
                                            className={`size-6 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                                selectedTeethSet.has(n)
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#FFD700]/50"
                                                    : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04]"
                                            }`}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex items-center justify-center gap-1 min-w-[440px]">
                                    {LOWER_RIGHT.map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => toggleToothNumber(n)}
                                            className={`size-6 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                                selectedTeethSet.has(n)
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#FFD700]/50"
                                                    : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04]"
                                            }`}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                    <span className="w-2 text-center text-slate-300 font-bold">|</span>
                                    {LOWER_LEFT.map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => toggleToothNumber(n)}
                                            className={`size-6 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                                                selectedTeethSet.has(n)
                                                    ? "bg-[#0A0A0A] text-[#FFD700] border-[#FFD700]/50"
                                                    : "bg-white text-[#404040] border-[#E7E2D8] hover:border-[#CA8A04]"
                                            }`}
                                        >
                                            {n}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ─── 4. Lab Vendor, Order Date, Expected Return Date & Optional Lab Price ─── */}
                    <div className={`grid grid-cols-1 gap-3 ${isDoctor ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#262626]">
                                {isDoctor ? "Preferred lab (optional)" : "Dental lab vendor"}
                                {!isDoctor && <span className="text-rose-500"> *</span>}
                            </Label>
                            <Input
                                required={!isDoctor}
                                value={labName}
                                onChange={(e) => setLabName(e.target.value)}
                                placeholder={isDoctor ? "Optional — reception assigns" : "e.g. Precision Ceramics Lab"}
                                className="h-9 text-xs bg-white border-[#D6D0C4]"
                            />
                        </div>

                        {!isDoctor && (
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#262626]">Order / sent date</Label>
                                <DatePicker
                                    value={sentDate}
                                    onChange={(v) => v && setSentDate(v)}
                                    compact
                                    allowClear={false}
                                    placeholder="Order date"
                                    headerLabel="Order / sent date"
                                    className="w-full"
                                />
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#262626]">Expected return date</Label>
                            <DatePicker
                                value={expectedDate}
                                onChange={setExpectedDate}
                                compact
                                placeholder="Select target date"
                                headerLabel="Expected return date"
                                className="w-full"
                            />
                        </div>

                        {!isDoctor && (
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#262626]">
                                    Lab price (PKR) <span className="text-[#737373] font-normal">(Opt.)</span>
                                </Label>
                                <Input
                                    type="number"
                                    min={0}
                                    value={cost}
                                    onChange={(e) => setCost(e.target.value)}
                                    placeholder="Add now or on receive"
                                    className="h-9 text-xs bg-white border-[#D6D0C4]"
                                />
                            </div>
                        )}
                    </div>

                    {/* ─── 5. Clinical Instructions ─── */}
                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#262626]">Clinical instructions &amp; occlusal notes</Label>
                        <Textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Margin design, occlusal clearance, pontic contour, metal/bisque trial instructions..."
                            className="min-h-[68px] resize-none text-xs bg-white border-[#D6D0C4]"
                        />
                    </div>

                    <DialogFooter className="pt-2 border-t border-[#F0ECE3]">
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="px-3.5 py-2 rounded-xl border border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9] font-bold text-xs cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving || (!isEditMode && patients.length === 0)}
                            className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold text-xs cursor-pointer disabled:opacity-50 shadow-xs"
                        >
                            {saving
                                ? "Saving..."
                                : isEditMode
                                  ? "Save changes"
                                  : isDoctor
                                    ? "Send request to reception"
                                    : "Create lab order"}
                        </button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
