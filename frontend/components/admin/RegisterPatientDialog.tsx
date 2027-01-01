"use client";

import { useState } from "react";
import { getKarachiDateKey } from "@/lib/format";
import {
    PersonAddOutlined,
    PersonOutlineOutlined,
    PhoneOutlined,
    EmailOutlined,
    CalendarMonthOutlined,
    HomeOutlined,
    CheckCircleOutlineOutlined,
    ErrorOutlineOutlined,
} from "@mui/icons-material";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
import { registerNewPatient } from "@/app/actions/patients";
import type { PatientRow } from "@/components/patients/PatientsTable";

interface RegisterPatientDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: (patient: PatientRow) => void;
}

export default function RegisterPatientDialog({
    open,
    onOpenChange,
    onSuccess,
}: RegisterPatientDialogProps) {
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [gender, setGender] = useState<"Male" | "Female" | "Other" | "">("");
    const [dateOfBirth, setDateOfBirth] = useState("");
    const [address, setAddress] = useState("");

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [archivedMatch, setArchivedMatch] = useState<{
        id: string;
        name: string;
        phone: string | null;
        patientCode: number | null;
    } | null>(null);
    const [successFeedback, setSuccessFeedback] = useState<string | null>(null);

    const resetForm = () => {
        setName("");
        setPhone("");
        setEmail("");
        setGender("");
        setDateOfBirth("");
        setAddress("");
        setErrorMessage(null);
        setArchivedMatch(null);
        setSuccessFeedback(null);
    };

    const handleDialogClose = (isOpen: boolean) => {
        if (!isOpen) {
            resetForm();
        }
        onOpenChange(isOpen);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage(null);
        setSuccessFeedback(null);

        if (!name.trim()) {
            setErrorMessage("Please enter patient's full name.");
            return;
        }

        if (!phone.trim()) {
            setErrorMessage("Please enter a valid contact phone number.");
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await registerNewPatient({
                name,
                phone,
                email: email || undefined,
                gender: gender || undefined,
                dateOfBirth: dateOfBirth || undefined,
                address: address || undefined,
            });

            if (!res.success || !res.patient) {
                if ("code" in res && res.code === "ARCHIVED_PATIENT_MATCH" && res.archivedPatient) {
                    setArchivedMatch(res.archivedPatient);
                }
                setErrorMessage(res.error || "Failed to register patient.");
                setIsSubmitting(false);
                return;
            }

            const shared = "sharedPhoneWith" in res && res.sharedPhoneWith?.length ? ` This number is also on ${res.sharedPhoneWith.join(", ")}.` : "";
            setSuccessFeedback(`Patient registered successfully with MRN #${res.patient.patientCode}!${shared}`);

            if (onSuccess) {
                onSuccess(res.patient as PatientRow);
            }

            setTimeout(() => {
                handleDialogClose(false);
            }, shared ? 3000 : 800);
        } catch (err: any) {
            setErrorMessage(err?.message || "An unexpected error occurred.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleDialogClose}>
            <DialogContent className="sm:max-w-lg p-0 overflow-hidden rounded-3xl border border-[#E7E2D8] shadow-2xl bg-white max-h-[92vh] flex flex-col font-sans">
                {/* ─── Header with Close Button Clearance ─── */}
                <div className="bg-gradient-to-b from-slate-50 to-white px-6 pt-6 pb-4 border-b border-[#E7E2D8]/70">
                    <DialogHeader className="pr-12 sm:pr-14 text-left">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-2xl bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center shrink-0 shadow-2xs">
                                <PersonAddOutlined sx={{ fontSize: 22 }} />
                            </div>
                            <div>
                                <DialogTitle className="text-lg sm:text-xl font-black text-[#111111] tracking-tight">
                                    Register New Patient
                                </DialogTitle>
                                <DialogDescription className="text-xs font-medium text-[#666666] mt-0.5">
                                    Enrolls patient into electronic registry with auto-assigned MRN.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                </div>

                {/* ─── Scrollable Form Body ─── */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                    {/* Feedback Banners */}
                    {errorMessage && (
                        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200/90 space-y-2 text-rose-700 text-xs font-semibold animate-in fade-in duration-200">
                            <div className="flex items-start gap-2.5">
                                <ErrorOutlineOutlined sx={{ fontSize: 18 }} className="shrink-0 mt-0.5" />
                                <span>{errorMessage}</span>
                            </div>
                            {archivedMatch && (
                                <button
                                    type="button"
                                    disabled={isSubmitting}
                                    onClick={async () => {
                                        setIsSubmitting(true);
                                        try {
                                            const r = await fetch(`/api/patient-records/${archivedMatch.id}`, { method: "POST" });
                                            if (!r.ok) throw new Error("Restore failed");
                                            const data = await r.json();
                                            setArchivedMatch(null);
                                            setErrorMessage(null);
                                            setSuccessFeedback(`Restored ${data.patient.name} cleanly!`);
                                            if (onSuccess) onSuccess(data.patient as PatientRow);
                                            setTimeout(() => handleDialogClose(false), 700);
                                        } catch {
                                            setErrorMessage("Could not restore archived patient.");
                                        } finally {
                                            setIsSubmitting(false);
                                        }
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer"
                                >
                                    Restore patient ({archivedMatch.name})
                                </button>
                            )}
                        </div>
                    )}
                    {successFeedback && (
                        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200/90 flex items-start gap-2.5 text-emerald-800 text-xs font-semibold animate-in fade-in duration-200">
                            <CheckCircleOutlineOutlined sx={{ fontSize: 18 }} className="shrink-0 mt-0.5 text-emerald-600" />
                            <span>{successFeedback}</span>
                        </div>
                    )}

                    {/* Section 1: Core Identity */}
                    <div className="space-y-3.5">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-bold text-[#404040] flex items-center gap-1.5">
                                <PersonOutlineOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                <span>Full Name *</span>
                            </Label>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. Sarah Khan"
                                required
                                disabled={isSubmitting}
                                className="h-10 text-xs sm:text-sm font-medium rounded-xl border-[#E7E2D8] focus-visible:ring-2 focus-visible:ring-[#FFD700]/30"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#404040] flex items-center gap-1.5">
                                    <PhoneOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                    <span>Phone / WhatsApp *</span>
                                </Label>
                                <Input
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="0300 1234567"
                                    required
                                    disabled={isSubmitting}
                                    className="h-10 text-xs sm:text-sm font-medium rounded-xl border-[#E7E2D8] focus-visible:ring-2 focus-visible:ring-[#FFD700]/30"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#404040] flex items-center gap-1.5">
                                    <EmailOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                    <span>Email (Optional)</span>
                                </Label>
                                <Input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="patient@example.com"
                                    disabled={isSubmitting}
                                    className="h-10 text-xs sm:text-sm font-medium rounded-xl border-[#E7E2D8] focus-visible:ring-2 focus-visible:ring-[#FFD700]/30"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Demographics */}
                    <div className="pt-2 border-t border-[#F0ECE3] space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#404040]">Gender</Label>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {(["Male", "Female", "Other"] as const).map((g) => (
                                        <button
                                            key={g}
                                            type="button"
                                            disabled={isSubmitting}
                                            onClick={() => setGender(gender === g ? "" : g)}
                                            className={`h-9 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                                                gender === g
                                                    ? "bg-[#FFFDF2] border-[#CA8A04] text-[#8A5E00] shadow-2xs"
                                                    : "bg-white border-[#E7E2D8] text-[#525252] hover:border-[#D6D0C4]"
                                            }`}
                                        >
                                            {g}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs font-bold text-[#404040] flex items-center gap-1.5">
                                    <CalendarMonthOutlined sx={{ fontSize: 14 }} className="text-[#8A5E00]" />
                                    <span>Date of Birth</span>
                                </Label>
                                <DatePicker
                                    value={dateOfBirth}
                                    onChange={setDateOfBirth}
                                    max={getKarachiDateKey()}
                                    placeholder="Select date of birth"
                                    disabled={isSubmitting}
                                    compact
                                />
                            </div>
                        </div>
                    </div>

                    {/* Section 3: Address */}
                    <div className="pt-2 border-t border-[#F0ECE3] space-y-1.5">
                        <Label className="text-xs font-bold text-[#404040] flex items-center gap-1.5">
                            <HomeOutlined sx={{ fontSize: 14 }} className="text-[#666666]" />
                            <span>Residential Address / City</span>
                        </Label>
                        <Input
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="e.g. House #14, Sector F-8/2, Islamabad"
                            disabled={isSubmitting}
                            className="h-10 text-xs sm:text-sm font-medium rounded-xl border-[#E7E2D8] focus-visible:ring-2 focus-visible:ring-[#FFD700]/30"
                        />
                    </div>
                </form>

                {/* ─── Footer Actions ─── */}
                <div className="px-6 py-4 bg-[#FAFAF9] border-t border-[#E7E2D8]/70 flex items-center justify-end gap-2.5">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => handleDialogClose(false)}
                        disabled={isSubmitting}
                        className="h-9 px-4 rounded-xl text-xs font-bold border-[#E7E2D8] text-[#525252] hover:bg-[#F5F3EE] cursor-pointer"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting || !name.trim() || !phone.trim()}
                        className="h-9 px-5 rounded-xl text-xs font-bold bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] shadow-xs cursor-pointer gap-1.5 disabled:opacity-50"
                    >
                        {isSubmitting ? (
                            <span>Registering...</span>
                        ) : (
                            <>
                                <PersonAddOutlined sx={{ fontSize: 16 }} />
                                <span>Register Patient</span>
                            </>
                        )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

