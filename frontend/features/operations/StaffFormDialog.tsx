"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import MarkEmailReadOutlined from "@mui/icons-material/MarkEmailReadOutlined";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StaffAccountRow } from "./types";

export interface StaffInviteResult {
    staffName: string;
    email: string;
    inviteLink: string;
    emailSent: boolean;
    emailError?: string | null;
    isReset?: boolean;
}

interface Props {
    open: boolean;
    editing: StaffAccountRow | null;
    onOpenChange: (open: boolean) => void;
    onSaved: (staff: StaffAccountRow, created: boolean, invite?: StaffInviteResult) => void;
}

export default function StaffFormDialog({ open, editing, onOpenChange, onSaved }: Props) {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (editing) {
            setName(editing.name);
            setEmail(editing.email || "");
            setPhone(editing.phone || "");
        } else {
            setName("");
            setEmail("");
            setPhone("");
        }
    }, [editing, open]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const url = editing ? `/api/staff-accounts/${editing.id}` : "/api/staff-accounts";
            const method = editing ? "PATCH" : "POST";
            const payload = { name, email, phone };
            const res = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Save failed");

            const invite: StaffInviteResult | undefined =
                !editing && data.inviteLink
                    ? {
                          staffName: data.staff.name,
                          email: data.staff.email || email,
                          inviteLink: data.inviteLink,
                          emailSent: Boolean(data.emailSent),
                          emailError: data.emailError || null,
                          isReset: false,
                      }
                    : undefined;

            onSaved(data.staff, !editing, invite);
            onOpenChange(false);
            toast.success(
                editing
                    ? "Staff account updated"
                    : data.emailSent
                      ? "Staff account created & invite emailed"
                      : "Staff account created — 24h invite link ready"
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Failed to save staff account");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md bg-white">
                <DialogHeader>
                    <DialogTitle>{editing ? "Edit staff account" : "Add staff / receptionist account"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                    <div>
                        <Label>Full name</Label>
                        <Input
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. Sara Raza"
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <Label>Gmail / Email address</Label>
                        <Input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="sara@gmail.com"
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <Label>Phone (optional)</Label>
                        <Input
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="0300 1234567"
                            className="mt-1"
                        />
                    </div>

                    {!editing && (
                        <div className="rounded-xl bg-[#FFFDF2] border border-[#EADBC1] p-3 flex items-start gap-2.5 text-[#8A5E00]">
                            <MarkEmailReadOutlined sx={{ fontSize: 18 }} className="text-[#8A5E00] shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                                <p className="font-bold">24-hour secure invite link</p>
                                <p className="text-[11px] text-[#8A5E00] leading-relaxed">
                                    Account will be created as <strong>Staff / Receptionist</strong>. A single-use 24-hour password setup link will be emailed to the address above (and shown for copying if needed).
                                </p>
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            className="px-3 py-1.5 rounded-lg border border-[#E7E2D8] text-[#525252] font-semibold cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold cursor-pointer disabled:opacity-50"
                        >
                            {saving ? "Sending..." : editing ? "Save changes" : "Create & send invite"}
                        </button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
