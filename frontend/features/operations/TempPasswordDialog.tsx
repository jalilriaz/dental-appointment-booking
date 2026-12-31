"use client";

import { useState } from "react";
import ContentCopyOutlined from "@mui/icons-material/ContentCopyOutlined";
import CheckOutlined from "@mui/icons-material/CheckOutlined";
import MarkEmailReadOutlined from "@mui/icons-material/MarkEmailReadOutlined";
import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import type { StaffInviteResult } from "./StaffFormDialog";

export default function TempPasswordDialog({
    result,
    onClose,
}: {
    result: StaffInviteResult | null;
    onClose: () => void;
}) {
    const [copied, setCopied] = useState(false);

    if (!result) return null;

    const handleCopy = async () => {
        await navigator.clipboard.writeText(result.inviteLink);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    return (
        <Dialog open={Boolean(result)} onOpenChange={(v) => { if (!v) onClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <MarkEmailReadOutlined className="text-[#8A5E00]" sx={{ fontSize: 20 }} />
                        {result.isReset ? "24-hour password reset link ready" : "24-hour account invite link ready"}
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-3 text-xs text-[#525252]">
                    {result.emailSent ? (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-emerald-900 font-medium">
                            Invite email sent successfully to <strong>{result.email}</strong>.{" "}
                            <strong>{result.staffName}</strong> can click the link in their inbox to set their personal password within 24 hours.
                        </div>
                    ) : (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-amber-900 flex items-start gap-2">
                            <WarningAmberOutlined sx={{ fontSize: 16 }} className="text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-bold">Email was not sent automatically</p>
                                <p className="text-[11px] mt-0.5">
                                    {result.emailError || "SMTP is not configured yet."} Add <code>SMTP_USER</code> and <code>SMTP_PASS</code> (Gmail App Password) to <code>frontend/.env</code>, or copy and share this one-time link below with <strong>{result.staffName}</strong>:
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-[#404040] uppercase tracking-wider">
                            One-time setup link (valid 24 hours)
                        </p>
                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8]">
                            <code className="font-mono text-[11px] text-[#111111] break-all select-all">
                                {result.inviteLink}
                            </code>
                            <button
                                type="button"
                                onClick={handleCopy}
                                aria-label="Copy invite link"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E7E2D8] bg-white hover:bg-[#F5F3EE] text-xs font-semibold text-[#404040] cursor-pointer shrink-0"
                            >
                                {copied ? <CheckOutlined sx={{ fontSize: 14 }} className="text-emerald-600" /> : <ContentCopyOutlined sx={{ fontSize: 14 }} />}
                                <span>{copied ? "Copied" : "Copy"}</span>
                            </button>
                        </div>
                    </div>

                    <p className="text-[11px] text-[#666666]">
                        This link is hashed in the database, expires automatically after 24 hours, and becomes invalid immediately after the user sets their password.
                        {result.isReset ? " All existing sessions for this account were also signed out." : ""}
                    </p>
                </div>
                <DialogFooter>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-semibold cursor-pointer"
                    >
                        Done
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
