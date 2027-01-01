"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/admin/shared";
import { formatKarachiDate } from "@/lib/format";

interface DoctorRow {
    id: string;
    name: string;
    role: string;
    pmdcReg?: string | null;
    qualifications: string;
    experience: string;
    specialty: string;
    operatory: string;
    consultationFee: number;
    image: string | null;
    isLead: boolean;
    isActive: boolean;
    workingDays: string;
    workStart: string;
    workEnd: string;
    breakStart: string | null;
    breakEnd: string | null;
    assignedServiceIds: string[];
    upcomingAppointmentsCount: number;
    _count: { appointments: number; primaryPatients: number };
    user: { id: string; email: string | null; phone: string | null; isActive: boolean; mustChangePassword: boolean } | null;
}

interface TreatmentOption {
    id: string;
    name: string;
    category: string;
}

interface LeaveRequestRow {
    id: string;
    doctorName: string;
    specialty: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: string;
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const EMPTY_FORM = {
    name: "",
    email: "",
    phone: "",
    setupMode: "invite" as "invite" | "password",
    password: "",
    role: "Consultant Dental Surgeon",
    qualifications: "BDS",
    experience: "5+ Years",
    specialty: "General Dentistry",
    operatory: "Chair 2",
    consultationFee: 2000,
    image: "/dr_sheriyaar.webp",
    workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
    workStart: "12:00",
    workEnd: "20:00",
    breakStart: "",
    breakEnd: "",
    assignedServiceIds: [] as string[],
};

export default function DoctorsAdminPanel({
    initialDoctors,
    treatments,
    initialLeaveRequests = [],
}: {
    initialDoctors: DoctorRow[];
    treatments: TreatmentOption[];
    initialLeaveRequests?: LeaveRequestRow[];
}) {
    const [doctors, setDoctors] = useState<DoctorRow[]>(initialDoctors);
    const [leaveRequests, setLeaveRequests] = useState<LeaveRequestRow[]>(initialLeaveRequests);
    const [modalOpen, setModalOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [inviteLink, setInviteLink] = useState<string | null>(null);

    async function refreshDoctors() {
        const res = await fetch("/api/admin/doctors");
        if (res.ok) {
            const data = await res.json();
            setDoctors(data.doctors || []);
        }
    }

    function openCreate() {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setInviteLink(null);
        setModalOpen(true);
    }

    function openEdit(doc: DoctorRow) {
        setEditingId(doc.id);
        setInviteLink(null);
        setForm({
            name: doc.name,
            email: doc.user?.email || "",
            phone: doc.user?.phone || "",
            setupMode: "invite",
            password: "",
            role: doc.role,
            qualifications: doc.qualifications,
            experience: doc.experience,
            specialty: doc.specialty,
            operatory: doc.operatory,
            consultationFee: doc.consultationFee,
            image: doc.image || "/dr_sheriyaar.webp",
            workingDays: doc.workingDays.split(",").map((d) => d.trim()).filter(Boolean),
            workStart: doc.workStart || "12:00",
            workEnd: doc.workEnd || "20:00",
            breakStart: doc.breakStart || "",
            breakEnd: doc.breakEnd || "",
            assignedServiceIds: doc.assignedServiceIds || [],
        });
        setModalOpen(true);
    }

    async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/admin/doctors/upload-photo", { method: "POST", body: fd });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Upload failed");
            setForm((prev) => ({ ...prev, image: data.url }));
            toast.success("Doctor photo uploaded.");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Photo upload failed");
        } finally {
            setUploadingPhoto(false);
        }
    }

    async function handleSave(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...form,
                workingDays: form.workingDays.join(","),
                breakStart: form.breakStart || null,
                breakEnd: form.breakEnd || null,
            };
            const url = editingId ? `/api/admin/doctors/${editingId}` : "/api/admin/doctors";
            const method = editingId ? "PATCH" : "POST";
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save doctor.");

            await refreshDoctors();
            if (!editingId && data.inviteLink) {
                setInviteLink(data.inviteLink);
                toast.success("Doctor created. Copy the 24-hour setup link below.");
            } else {
                setModalOpen(false);
                toast.success(editingId ? "Doctor updated." : "Doctor created.");
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Save failed");
        } finally {
            setSaving(false);
        }
    }

    async function handleToggleActive(doc: DoctorRow) {
        const reactivate = !doc.isActive;
        try {
            const res = await fetch(`/api/admin/doctors/${doc.id}/deactivate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reactivate }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Action failed");
            toast.success(reactivate ? `${doc.name} reactivated.` : `${doc.name} deactivated and sessions invalidated.`);
            await refreshDoctors();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update doctor status");
        }
    }

    function toggleDay(day: string) {
        setForm((prev) => ({
            ...prev,
            workingDays: prev.workingDays.includes(day)
                ? prev.workingDays.filter((d) => d !== day)
                : [...prev.workingDays, day],
        }));
    }

    function toggleService(id: string) {
        setForm((prev) => ({
            ...prev,
            assignedServiceIds: prev.assignedServiceIds.includes(id)
                ? prev.assignedServiceIds.filter((s) => s !== id)
                : [...prev.assignedServiceIds, id],
        }));
    }

    async function handleLeaveDecision(id: string, status: "APPROVED" | "REJECTED") {
        try {
            const res = await fetch("/api/admin/leave-requests", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, status }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to review leave request");
            setLeaveRequests((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
            toast.success(`Leave request ${status.toLowerCase()}.`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Action failed");
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title="Doctors Management"
                subtitle="Create, edit, and deactivate doctor accounts, working schedules, and assigned services."
                actions={
                    <button
                        type="button"
                        onClick={openCreate}
                        className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold cursor-pointer"
                    >
                        + Add Doctor
                    </button>
                }
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {doctors.map((doc) => (
                    <div
                        key={doc.id}
                        className={`rounded-2xl border p-5 bg-white space-y-4 ${
                            doc.isActive ? "border-[#E7E2D8]" : "border-rose-200 bg-rose-50/30 opacity-85"
                        }`}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <img
                                    src={doc.image || "/dr_sheriyaar.webp"}
                                    alt={doc.name}
                                    className="size-12 rounded-xl object-cover border border-[#E7E2D8]"
                                />
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-extrabold text-[#111111]">{doc.name}</h3>
                                        {doc.isLead && (
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                                                Lead
                                            </span>
                                        )}
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                doc.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-100 text-rose-700"
                                            }`}
                                        >
                                            {doc.isActive ? "Active" : "Deactivated"}
                                        </span>
                                    </div>
                                    <p className="text-xs text-[#666666]">{doc.role}</p>
                                    <p className="text-[11px] text-[#666666]">{doc.user?.email || "No linked login"}</p>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-[#FAFAF9] rounded-xl p-3 border border-[#F0ECE3]">
                            <div>
                                <span className="text-[10px] uppercase text-[#737373] font-bold block">Schedule</span>
                                <span className="font-semibold text-[#404040]">{doc.workStart} – {doc.workEnd}</span>
                                {doc.breakStart && doc.breakEnd && (
                                    <span className="block text-[11px] text-[#666666]">Break {doc.breakStart}–{doc.breakEnd}</span>
                                )}
                            </div>
                            <div>
                                <span className="text-[10px] uppercase text-[#737373] font-bold block">Workload</span>
                                <span className="font-semibold text-[#404040]">
                                    {doc._count.primaryPatients} patients · {doc.upcomingAppointmentsCount} upcoming
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => openEdit(doc)}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-xs font-semibold text-[#404040] hover:bg-[#FAFAF9] cursor-pointer"
                            >
                                Edit Profile
                            </button>
                            <Link
                                href={`/admin/patients?doctorId=${doc.id}`}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-xs font-semibold text-[#8A5E00] hover:bg-[#FFFDF2]"
                            >
                                View Patients
                            </Link>
                            <Link
                                href={`/admin/appointments?doctorId=${doc.id}`}
                                className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-xs font-semibold text-[#8A5E00] hover:bg-[#FFFDF2]"
                            >
                                View Calendar
                            </Link>
                            {!doc.isLead && (
                                <button
                                    type="button"
                                    onClick={() => handleToggleActive(doc)}
                                    className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                        doc.isActive
                                            ? "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                                            : "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                    }`}
                                >
                                    {doc.isActive ? "Deactivate" : "Reactivate"}
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {leaveRequests.length > 0 && (
                <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                    <div className="px-5 py-3 border-b border-[#F0ECE3] text-sm font-extrabold text-[#111111]">
                        Doctor Leave Requests
                    </div>
                    <div className="divide-y divide-[#F0ECE3]">
                        {leaveRequests.map((lr) => (
                            <div key={lr.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div>
                                    <div className="font-bold text-[#111111]">
                                        {lr.doctorName} · {formatKarachiDate(lr.startDate, "medium")} – {formatKarachiDate(lr.endDate, "medium")}
                                    </div>
                                    <div className="text-[#666666]">{lr.reason}</div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {lr.status === "PENDING" ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => handleLeaveDecision(lr.id, "APPROVED")}
                                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                                            >
                                                Approve
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleLeaveDecision(lr.id, "REJECTED")}
                                                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                                            >
                                                Reject
                                            </button>
                                        </>
                                    ) : (
                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${lr.status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                                            {lr.status}
                                        </span>
                                    )}
                                    {lr.status === "APPROVED" && (
                                        <button
                                            type="button"
                                            onClick={() => handleLeaveDecision(lr.id, "REJECTED")}
                                            className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] hover:bg-[#FAFAF9] font-bold cursor-pointer"
                                        >
                                            Cancel leave
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {modalOpen && (
                <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl border border-[#E7E2D8] max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-[#F0ECE3] pb-3">
                            <h2 className="text-base font-extrabold text-[#111111]">
                                {editingId ? "Edit Doctor Profile" : "Add New Doctor"}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="text-xs font-bold text-[#737373] hover:text-[#404040] cursor-pointer"
                            >
                                Close
                            </button>
                        </div>

                        {inviteLink ? (
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                                <p className="font-bold text-emerald-900">Doctor Account Created (24-Hour Invite Link):</p>
                                <input
                                    readOnly
                                    value={inviteLink}
                                    onClick={(e) => (e.target as HTMLInputElement).select()}
                                    className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 font-mono text-[11px]"
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText(inviteLink);
                                        toast.success("Invite link copied.");
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                                >
                                    Copy Invite Link
                                </button>
                            </div>
                        ) : (
                            <form onSubmit={handleSave} className="space-y-4 text-xs">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Full Name *</label>
                                        <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Email (Login) *</label>
                                        <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Phone</label>
                                        <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Specialization</label>
                                        <input value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Designation / Role</label>
                                        <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                </div>

                                {!editingId && (
                                    <div className="p-3 rounded-xl bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00]">
                                        A secure 24-hour single-use invite link will be generated so the doctor can set their own password.
                                    </div>
                                )}

                                <div>
                                    <label className="font-bold text-[#404040] block mb-1">Doctor Photo (JPG/PNG/WEBP, max 5MB)</label>
                                    <div className="flex items-center gap-3">
                                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                                        {uploadingPhoto && <span className="text-[#8A5E00] font-semibold">Uploading...</span>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Work Start</label>
                                        <input type="time" value={form.workStart} onChange={(e) => setForm({ ...form, workStart: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Work End</label>
                                        <input type="time" value={form.workEnd} onChange={(e) => setForm({ ...form, workEnd: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Break Start</label>
                                        <input type="time" value={form.breakStart} onChange={(e) => setForm({ ...form, breakStart: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                    <div>
                                        <label className="font-bold text-[#404040] block mb-1">Break End</label>
                                        <input type="time" value={form.breakEnd} onChange={(e) => setForm({ ...form, breakEnd: e.target.value })} className="w-full px-2 py-1.5 rounded-lg border border-[#E7E2D8]" />
                                    </div>
                                </div>

                                <div>
                                    <label className="font-bold text-[#404040] block mb-1">Working Days</label>
                                    <div className="flex flex-wrap gap-2">
                                        {WEEKDAYS.map((day) => (
                                            <button
                                                key={day}
                                                type="button"
                                                onClick={() => toggleDay(day)}
                                                className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                                                    form.workingDays.includes(day)
                                                        ? "bg-[#0A0A0A] text-[#FFD700] border-[#CA8A04]"
                                                        : "bg-white text-[#525252] border-[#E7E2D8]"
                                                }`}
                                            >
                                                {day.slice(0, 3)}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="font-bold text-[#404040] block mb-1">Assigned Services ({form.assignedServiceIds.length})</label>
                                    <div className="max-h-36 overflow-y-auto border border-[#E7E2D8] rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                        {treatments.map((t) => (
                                            <label key={t.id} className="flex items-center gap-2 cursor-pointer p-1 rounded hover:bg-[#FAFAF9]">
                                                <input
                                                    type="checkbox"
                                                    checked={form.assignedServiceIds.includes(t.id)}
                                                    onChange={() => toggleService(t.id)}
                                                />
                                                <span className="truncate">{t.name}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-2">
                                    <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-[#E7E2D8] font-semibold cursor-pointer">
                                        Cancel
                                    </button>
                                    <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold cursor-pointer disabled:opacity-50">
                                        {saving ? "Saving..." : editingId ? "Save Changes" : "Create Doctor"}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
