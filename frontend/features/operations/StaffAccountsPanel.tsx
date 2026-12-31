"use client";

import { useState } from "react";
import { toast } from "sonner";
import AddOutlined from "@mui/icons-material/AddOutlined";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import EditOutlined from "@mui/icons-material/EditOutlined";
import LockResetOutlined from "@mui/icons-material/LockResetOutlined";
import PersonOffOutlined from "@mui/icons-material/PersonOffOutlined";
import PersonAddAlt1Outlined from "@mui/icons-material/PersonAddAlt1Outlined";
import { ConfirmDialog, PageHeader, StatCard, StatusBadge } from "@/components/admin/shared";
import { formatKarachiDate } from "@/lib/format";
import StaffFormDialog, { type StaffInviteResult } from "./StaffFormDialog";
import TempPasswordDialog from "./TempPasswordDialog";
import type { StaffAccountRow } from "./types";

export default function StaffAccountsPanel({ initialStaff }: { initialStaff: StaffAccountRow[] }) {
    const [list, setList] = useState<StaffAccountRow[]>(initialStaff);
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<StaffAccountRow | null>(null);
    const [toggleTarget, setToggleTarget] = useState<StaffAccountRow | null>(null);
    const [resetTarget, setResetTarget] = useState<StaffAccountRow | null>(null);
    const [inviteResult, setInviteResult] = useState<StaffInviteResult | null>(null);
    const [busy, setBusy] = useState(false);

    const activeCount = list.filter((s) => s.isActive).length;
    const staffCount = list.filter((s) => s.isActive && s.role === "STAFF").length;

    const handleToggleActive = async () => {
        if (!toggleTarget) return;
        setBusy(true);
        try {
            const res = await fetch(`/api/staff-accounts/${toggleTarget.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ isActive: !toggleTarget.isActive }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to update account status");
            setList((prev) => prev.map((s) => (s.id === toggleTarget.id ? data.staff : s)));
            toast.success(data.staff.isActive ? "Account reactivated" : "Account deactivated and sessions invalidated");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to update account status");
        } finally {
            setBusy(false);
            setToggleTarget(null);
        }
    };

    const handleResetPassword = async () => {
        if (!resetTarget) return;
        setBusy(true);
        try {
            const res = await fetch(`/api/staff-accounts/${resetTarget.id}/reset-password`, { method: "POST" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Password reset failed");
            setInviteResult({
                staffName: data.staffName || resetTarget.name,
                email: data.email || resetTarget.email || "",
                inviteLink: data.inviteLink,
                emailSent: Boolean(data.emailSent),
                emailError: data.emailError || null,
                isReset: true,
            });
            toast.success(data.emailSent ? "Password reset link emailed" : "24-hour password reset link generated");
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Password reset failed");
        } finally {
            setBusy(false);
            setResetTarget(null);
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader
                title="Staff accounts"
                subtitle="Invite receptionists with 24-hour email setup links, deactivate accounts with immediate session revocation, and send password reset links."
                actions={
                    <button
                        type="button"
                        onClick={() => { setEditing(null); setFormOpen(true); }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer"
                    >
                        <AddOutlined sx={{ fontSize: 16 }} /> Add staff account
                    </button>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard label="Active accounts" value={activeCount} icon={<BadgeOutlined sx={{ fontSize: 18 }} />} iconTone="teal" />
                <StatCard label="Active reception staff" value={staffCount} icon={<PersonAddAlt1Outlined sx={{ fontSize: 18 }} />} iconTone="sky" />
                <StatCard label="Deactivated accounts" value={list.length - activeCount} icon={<PersonOffOutlined sx={{ fontSize: 18 }} />} iconTone="amber" />
            </div>

            <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[#525252] font-semibold">
                        <tr>
                            <th className="px-4 py-3">Staff member</th>
                            <th className="px-4 py-3">Role</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Added</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {list.map((s) => (
                            <tr key={s.id} className={!s.isActive ? "bg-[#FAFAF9]/70 text-[#666666]" : "hover:bg-[#FAFAF9]"}>
                                <td className="px-4 py-3">
                                    <p className="font-semibold text-[#111111]">{s.name}</p>
                                    <p className="text-[11px] text-[#666666]">{s.email}{s.phone ? ` · ${s.phone}` : ""}</p>
                                    {s.mustChangePassword && (
                                        <span className="text-[10px] font-semibold text-amber-700">
                                            Password change required on next login
                                        </span>
                                    )}
                                </td>
                                <td className="px-4 py-3 font-semibold">
                                    {s.role === "ADMIN" ? "Clinic Admin" : "Staff / Receptionist"}
                                </td>
                                <td className="px-4 py-3">
                                    <StatusBadge status={s.isActive ? "ACTIVE" : "DEACTIVATED"} />
                                </td>
                                <td className="px-4 py-3 text-[#666666]">{formatKarachiDate(s.createdAt, "short")}</td>
                                <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                                    <button
                                        type="button"
                                        onClick={() => { setEditing(s); setFormOpen(true); }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E2D8] hover:bg-[#F5F3EE] font-semibold cursor-pointer"
                                    >
                                        <EditOutlined sx={{ fontSize: 14 }} /> Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setResetTarget(s)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E7E2D8] hover:bg-[#F5F3EE] font-semibold cursor-pointer"
                                    >
                                        <LockResetOutlined sx={{ fontSize: 14 }} /> Send reset link
                                    </button>
                                    {s.role !== "ADMIN" && (
                                        <button
                                            type="button"
                                            onClick={() => setToggleTarget(s)}
                                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                                                s.isActive
                                                    ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                                                    : "border-[#EADBC1] text-[#8A5E00] hover:bg-[#FFFDF2]"
                                            }`}
                                        >
                                            {s.isActive ? "Deactivate" : "Reactivate"}
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <StaffFormDialog
                open={formOpen}
                editing={editing}
                onOpenChange={setFormOpen}
                onSaved={(row, created, invite) => {
                    setList((prev) => (created ? [row, ...prev] : prev.map((x) => (x.id === row.id ? row : x))));
                    if (invite) setInviteResult(invite);
                }}
            />
            <TempPasswordDialog result={inviteResult} onClose={() => setInviteResult(null)} />

            <ConfirmDialog
                open={Boolean(toggleTarget)}
                onOpenChange={(v) => { if (!v) setToggleTarget(null); }}
                title={toggleTarget?.isActive ? `Deactivate ${toggleTarget.name}?` : `Reactivate ${toggleTarget?.name}?`}
                description={toggleTarget?.isActive ? "Their active sessions will be invalidated immediately and they will be blocked from signing in." : "This restores account access with their existing role."}
                confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Reactivate"}
                variant={toggleTarget?.isActive ? "danger" : "primary"}
                loading={busy}
                onConfirm={handleToggleActive}
            />
            <ConfirmDialog
                open={Boolean(resetTarget)}
                onOpenChange={(v) => { if (!v) setResetTarget(null); }}
                title={`Send password reset link to ${resetTarget?.name}?`}
                description="Generates a 24-hour single-use password setup link, emails it to their inbox, and signs out all active sessions immediately."
                confirmLabel="Send 24h reset link"
                variant="primary"
                loading={busy}
                onConfirm={handleResetPassword}
            />
        </div>
    );
}
