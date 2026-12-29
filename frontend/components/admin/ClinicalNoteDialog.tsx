"use client";
import { fetchApi } from "@/lib/api-client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import SaveOutlinedIcon from "@mui/icons-material/SaveOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import MedicalServicesOutlinedIcon from "@mui/icons-material/MedicalServicesOutlined";
import MedicationOutlinedIcon from "@mui/icons-material/MedicationOutlined";
import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import CheckCircleOutlineOutlinedIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import { Badge } from "@/components/ui/badge";
import MedicalAlertBanner from "@/components/shared/MedicalAlertBanner";
import OdontogramChart, { type OdontogramData } from "@/components/admin/OdontogramChart";

interface ClinicalNote {
    id: string;
    diagnosis: string | null;
    treatmentDone: string;
    prescription: string | null;
    remarks: string | null;
    odontogramData?: OdontogramData | null;
    createdAt: string;
    updatedAt: string;
}

interface ClinicalNoteDialogProps {
    appointmentId: string;
    patientName: string;
    treatmentName: string;
    appointmentDate: string;
    medicalAlerts?: string | null;
    allergies?: string[] | null;
    medications?: string[] | null;
    existingNote?: ClinicalNote | null;
    onNoteSaved?: () => void;
    readOnly?: boolean;
    compact?: boolean;
    customTrigger?: React.ReactNode;
    useDoctorEndpoint?: boolean;
    initialCaseOutcome?: "ONGOING" | "COMPLETED";
    onRequestNextSession?: () => void;
}

export default function ClinicalNoteDialog({
    appointmentId,
    patientName,
    treatmentName,
    appointmentDate,
    medicalAlerts,
    allergies,
    medications,
    existingNote,
    onNoteSaved,
    readOnly = false,
    compact = false,
    customTrigger,
    useDoctorEndpoint = false,
    initialCaseOutcome = "COMPLETED",
    onRequestNextSession,
}: ClinicalNoteDialogProps) {
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [deleted, setDeleted] = useState(false);

    const [diagnosis, setDiagnosis] = useState(existingNote?.diagnosis || "");
    const [treatmentDone, setTreatmentDone] = useState(existingNote?.treatmentDone || "");
    const [prescription, setPrescription] = useState(existingNote?.prescription || "");
    const [remarks, setRemarks] = useState(existingNote?.remarks || "");
    const [odontogramData, setOdontogramData] = useState<OdontogramData>(
        (existingNote?.odontogramData as OdontogramData) || {}
    );
    const [caseOutcome, setCaseOutcome] = useState<"ONGOING" | "COMPLETED">(initialCaseOutcome);

    const hasNote = !!existingNote;

    useEffect(() => {
        if (!open) return;
        setDiagnosis(existingNote?.diagnosis || "");
        setTreatmentDone(existingNote?.treatmentDone || treatmentName || "");
        setPrescription(existingNote?.prescription || "");
        setRemarks(existingNote?.remarks || "");
        setOdontogramData((existingNote?.odontogramData as OdontogramData) || {});
        setCaseOutcome(initialCaseOutcome);
        setConfirmDelete(false);
        setError("");
        setSuccess(false);
        setDeleted(false);
    }, [open, existingNote, initialCaseOutcome, treatmentName]);

    // If read-only and no note, don't show anything
    if (readOnly && !hasNote) return null;

    async function handleSave(bookNextAfterSave = false) {
        if (readOnly) return;
        if (!treatmentDone.trim()) {
            setError("Treatment done is required");
            return;
        }
        setError("");
        setSaving(true);
        setSuccess(false);

        const effectiveOutcome = bookNextAfterSave ? "ONGOING" : caseOutcome;

        try {
            const payload = JSON.stringify({
                diagnosis: diagnosis.trim() || null,
                treatmentDone: treatmentDone.trim(),
                prescription: prescription.trim() || null,
                remarks: remarks.trim() || null,
                odontogramData: Object.keys(odontogramData).length > 0 ? odontogramData : null,
                noteId: existingNote?.id || undefined,
                caseOutcome: effectiveOutcome,
            });
            const res = useDoctorEndpoint
                ? await fetch(`/api/doctor/appointments/${appointmentId}/notes`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: payload,
                  })
                : await fetchApi(`/api/appointments/${appointmentId}/notes`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: payload,
                  });

            const data = await res.json();
            if (res.ok && (data.success || data.note)) {
                setSuccess(true);
                onNoteSaved?.();
                if (bookNextAfterSave && onRequestNextSession) {
                    setOpen(false);
                    setSuccess(false);
                    onRequestNextSession();
                } else {
                    setTimeout(() => {
                        setOpen(false);
                        setSuccess(false);
                    }, 800);
                }
            } else {
                setError(data.error || "Failed to save note");
            }
        } catch {
            setError("Something went wrong");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete() {
        if (readOnly || !existingNote) return;
        setError("");
        setDeleting(true);
        try {
            const res = useDoctorEndpoint
                ? await fetch(
                      `/api/doctor/appointments/${appointmentId}/notes?noteId=${encodeURIComponent(existingNote.id)}`,
                      { method: "DELETE", credentials: "include" }
                  )
                : await fetchApi(`/api/appointments/${appointmentId}/notes/${existingNote.id}`, {
                      method: "DELETE",
                      credentials: "include",
                  });

            const data = await res.json();
            if (!res.ok) {
                setError(data.error || "Failed to delete clinical note");
                return;
            }
            setDeleted(true);
            setConfirmDelete(false);
            onNoteSaved?.();
            setTimeout(() => {
                setOpen(false);
                setDeleted(false);
            }, 700);
        } catch {
            setError("Something went wrong while deleting the note");
        } finally {
            setDeleting(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {customTrigger ? (
                    customTrigger
                ) : compact ? (
                    <button
                        type="button"
                        className={`p-1.5 rounded-xl border transition-all cursor-pointer relative inline-flex items-center justify-center shrink-0 ${
                            hasNote
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100/70"
                                : "bg-white text-slate-600 border-slate-200 hover:text-teal-700 hover:bg-teal-50"
                        }`}
                        title={hasNote ? "View Clinical Notes" : "Add Clinical Notes"}
                    >
                        <DescriptionOutlinedIcon sx={{ fontSize: 15 }} />
                        {hasNote && (
                            <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                        )}
                    </button>
                ) : (
                    <Button
                        variant={hasNote ? "outline" : "default"}
                        size="sm"
                        className={hasNote
                            ? "text-emerald-700 border-emerald-300 hover:bg-emerald-50 gap-1.5 cursor-pointer transition-premium bg-emerald-50/50"
                            : "bg-teal-600 hover:bg-teal-700 text-white gap-1.5 cursor-pointer transition-premium shadow-xs border-0"
                        }
                    >
                        <DescriptionOutlinedIcon className="size-3.5" />
                        {hasNote ? "View Notes" : "Add Notes"}
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl bg-white border-slate-200 text-slate-900 shadow-2xl flex flex-col p-0 max-h-[90vh] overflow-hidden">
                {/* Sticky Header */}
                <div className="px-6 pt-6 pb-4 border-b border-slate-200 shrink-0">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-lg text-slate-900">
                            <AssignmentOutlinedIcon className="size-5 text-teal-600" />
                            {readOnly ? "View Clinical Notes" : "Clinical Notes"}
                        </DialogTitle>
                        <DialogDescription className="text-slate-600">
                            <span className="font-semibold text-slate-900">{patientName}</span>
                            {" · "}
                            <span className="font-medium text-slate-700">{treatmentName}</span>
                            {" · "}
                            <span className="text-slate-500">{appointmentDate}</span>
                        </DialogDescription>
                    </DialogHeader>
                </div>
                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-4">
                    <MedicalAlertBanner alerts={medicalAlerts} allergies={allergies} medications={medications} className="mb-4" />

                    {success || deleted ? (
                        <div className="py-8 text-center">
                            <div className={`size-12 rounded-full border flex items-center justify-center mx-auto mb-3 ${
                                deleted
                                    ? "bg-red-50 border-red-200"
                                    : "bg-emerald-50 border-emerald-200"
                            }`}>
                                {deleted ? (
                                    <DeleteOutlineOutlinedIcon className="size-6 text-red-600" />
                                ) : (
                                    <SaveOutlinedIcon className="size-6 text-emerald-600" />
                                )}
                            </div>
                            <p className="font-semibold text-slate-900">
                                {deleted ? "Clinical note deleted." : "Notes saved successfully!"}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Diagnosis */}
                            <div className="space-y-2">
                                <Label className="flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                                    <MedicalServicesOutlinedIcon className="size-3.5 text-blue-600" />
                                    Diagnosis
                                    {!readOnly && <Badge variant="secondary" className="text-[10px] ml-1 bg-slate-100 text-slate-700">Optional</Badge>}
                                </Label>
                                <Textarea
                                    placeholder={readOnly ? "No diagnosis recorded" : "e.g. Mild gingivitis on lower left quadrant..."}
                                    value={diagnosis}
                                    onChange={(e) => setDiagnosis(e.target.value)}
                                    className="resize-none min-h-[70px] bg-white border-slate-200 text-slate-900 focus:border-teal-500"
                                    disabled={readOnly}
                                />
                            </div>

                            {/* Treatment Done */}
                            <div className="space-y-2">
                                <Label className="flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                                    <AssignmentOutlinedIcon className="size-3.5 text-teal-600" />
                                    Treatment Done {!readOnly && <span className="text-red-500">*</span>}
                                </Label>
                                <Textarea
                                    placeholder={readOnly ? "-" : "e.g. Scaling and polishing performed, composite filling on tooth #36..."}
                                    value={treatmentDone}
                                    onChange={(e) => setTreatmentDone(e.target.value)}
                                    className="resize-none min-h-[80px] bg-white border-slate-200 text-slate-900 focus:border-teal-500"
                                    disabled={readOnly}
                                />
                            </div>

                            {/* Prescription */}
                            <div className="space-y-2">
                                <Label className="flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                                    <MedicationOutlinedIcon className="size-3.5 text-teal-600" />
                                    Prescription
                                    {!readOnly && <Badge variant="secondary" className="text-[10px] ml-1 bg-slate-100 text-slate-700">Optional</Badge>}
                                </Label>
                                <Textarea
                                    placeholder={readOnly ? "No prescription recorded" : "e.g. Amoxicillin 500mg TID x 5 days, Ibuprofen 400mg PRN..."}
                                    value={prescription}
                                    onChange={(e) => setPrescription(e.target.value)}
                                    className="resize-none min-h-[70px] bg-white border-slate-200 text-slate-900 focus:border-teal-500"
                                    disabled={readOnly}
                                />
                            </div>

                            {/* Remarks */}
                            <div className="space-y-2">
                                <Label className="flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                                    <ChatBubbleOutlineOutlinedIcon className="size-3.5 text-amber-600" />
                                    Remarks / Follow-up
                                    {!readOnly && <Badge variant="secondary" className="text-[10px] ml-1 bg-slate-100 text-slate-700">Optional</Badge>}
                                </Label>
                                <Textarea
                                    placeholder={readOnly ? "No remarks" : "e.g. Follow up in 2 weeks, avoid hard food for 24 hours..."}
                                    value={remarks}
                                    onChange={(e) => setRemarks(e.target.value)}
                                    className="resize-none min-h-[60px] bg-white border-slate-200 text-slate-900 focus:border-teal-500"
                                    disabled={readOnly}
                                />
                            </div>

                            {/* Odontogram - Dental Chart */}
                            <div className="space-y-2 pt-2 border-t border-slate-200">
                                <Label className="flex items-center gap-1.5 text-slate-700 font-semibold text-xs">
                                    🦷 Visual Dental Chart (Odontogram)
                                    {!readOnly && <Badge variant="secondary" className="text-[10px] ml-1 bg-slate-100 text-slate-700">Optional</Badge>}
                                </Label>
                                <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-x-auto">
                                    <div className="min-w-max p-4">
                                        <OdontogramChart
                                            value={odontogramData}
                                            onChange={setOdontogramData}
                                            readOnly={readOnly}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Treatment Case Outcome Selector (1A) */}
                            {!readOnly && (
                                <div className="space-y-2 pt-3 border-t border-slate-200">
                                    <Label className="text-slate-800 font-bold text-xs">
                                        Overall Treatment Status After This Visit
                                    </Label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setCaseOutcome("ONGOING")}
                                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                caseOutcome === "ONGOING"
                                                    ? "bg-teal-50 border-teal-500 ring-1 ring-teal-500/30"
                                                    : "bg-white border-slate-200 hover:bg-slate-50"
                                            }`}
                                        >
                                            <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                                                <CalendarMonthOutlinedIcon sx={{ fontSize: 15 }} className="text-teal-600" />
                                                <span>Ongoing — Needs Next Session</span>
                                            </p>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Keeps this treatment case open so follow-up visits group together.
                                            </p>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setCaseOutcome("COMPLETED")}
                                            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                                caseOutcome === "COMPLETED"
                                                    ? "bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30"
                                                    : "bg-white border-slate-200 hover:bg-slate-50"
                                            }`}
                                        >
                                            <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                                                <CheckCircleOutlineOutlinedIcon sx={{ fontSize: 15 }} className="text-emerald-600" />
                                                <span>Final Visit — Case Complete</span>
                                            </p>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Marks the overall procedure clinically finished.
                                            </p>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 border border-red-200">{error}</p>
                            )}
                        </div>
                    )}
                </div>

                {!success && !deleted && !readOnly && (
                    <div className="px-6 py-4 border-t border-slate-200 shrink-0">
                        <DialogFooter className="flex-wrap items-center justify-between gap-2 sm:justify-between">
                            <div className="flex items-center gap-2">
                                {hasNote && !confirmDelete && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setConfirmDelete(true)}
                                        disabled={saving || deleting}
                                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                                    >
                                        <DeleteOutlineOutlinedIcon className="size-4 mr-1.5" />
                                        Delete
                                    </Button>
                                )}
                                {hasNote && confirmDelete && (
                                    <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1">
                                        <span className="text-xs font-semibold text-red-700">Delete note?</span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={handleDelete}
                                            disabled={deleting}
                                            className="h-7 px-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                                        >
                                            {deleting ? "Deleting..." : "Confirm"}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setConfirmDelete(false)}
                                            disabled={deleting}
                                            className="h-7 px-2 text-xs text-slate-600 hover:bg-white cursor-pointer"
                                        >
                                            Cancel
                                        </Button>
                                    </div>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Button variant="outline" onClick={() => setOpen(false)} className="border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer">
                                    Cancel
                                </Button>
                                {caseOutcome === "ONGOING" && onRequestNextSession && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => handleSave(true)}
                                        disabled={saving || deleting}
                                        className="border-teal-300 bg-teal-50/80 text-teal-900 hover:bg-teal-100 font-semibold cursor-pointer"
                                    >
                                        <CalendarMonthOutlinedIcon sx={{ fontSize: 16 }} className="mr-1.5 text-teal-700" />
                                        Save &amp; Book Next Session
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    onClick={() => handleSave(false)}
                                    disabled={saving || deleting}
                                    className="bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                                >
                                    {saving ? (
                                        <>
                                            <AutorenewOutlinedIcon className="size-4 mr-2 animate-spin" />
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <SaveOutlinedIcon className="size-4 mr-2" />
                                            {hasNote ? "Update Notes" : "Save Notes"}
                                        </>
                                    )}
                                </Button>
                            </div>
                        </DialogFooter>
                    </div>
                )}
                {!success && !deleted && readOnly && (
                    <div className="px-6 py-4 border-t border-slate-200 shrink-0">
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setOpen(false)} className="border-slate-300 text-slate-700 hover:bg-slate-100">
                                Close
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
