"use client";
import { fetchApi } from "@/lib/api-client";

import { useState, useEffect } from "react";

import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import CheckOutlinedIcon from "@mui/icons-material/CheckOutlined";
import OpenInNewOutlinedIcon from "@mui/icons-material/OpenInNewOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface SendPrecautionsModalProps {
    appointmentId: string | null;
    patientName?: string;
    patientPhone?: string | null;
    treatmentName?: string;
    isOpen: boolean;
    onClose: () => void;
}

export default function SendPrecautionsModal({
    appointmentId,
    patientName,
    patientPhone,
    treatmentName,
    isOpen,
    onClose,
}: SendPrecautionsModalProps) {
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [copied, setCopied] = useState(false);
    const [message, setMessage] = useState<string>("");
    const [whatsappUrl, setWhatsappUrl] = useState<string>("");

    useEffect(() => {
        if (isOpen && appointmentId) {
            fetchPreview(appointmentId);
        } else {
            setMessage("");
            setWhatsappUrl("");
        }
    }, [isOpen, appointmentId]);

    async function fetchPreview(id: string) {
        setLoadingPreview(true);
        try {
            const res = await fetchApi(`/api/appointments/${id}/send-precautions`, { credentials: "include" });
            const data = await res.json();
            if (res.ok && data.success) {
                setMessage(data.message);
                setWhatsappUrl(data.whatsappUrl);
            } else {
                toast.error("Failed to load precautions preview", {
                    description: data.error || "Please try again.",
                });
            }
        } catch {
            toast.error("Network error while loading precautions preview");
        } finally {
            setLoadingPreview(false);
        }
    }

    const handleCopy = () => {
        if (!message) return;
        navigator.clipboard.writeText(message);
        setCopied(true);
        toast.success("Care precautions copied to clipboard");
        setTimeout(() => setCopied(false), 2000);
    };

    const handleOpenWhatsAppWeb = () => {
        if (!whatsappUrl) return;
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[540px] bg-white border-[#E7E2D8] text-[#111111] shadow-2xl">
                <DialogHeader>
                    <div className="mx-auto size-12 rounded-full bg-emerald-50 flex items-center justify-center mb-2 border border-emerald-200">
                        <ChatBubbleOutlineOutlinedIcon className="size-6 text-emerald-600" />
                    </div>
                    <DialogTitle className="text-center text-xl font-bold text-[#111111]">
                        Send Care Precautions via WhatsApp
                    </DialogTitle>
                    <DialogDescription className="text-center text-[#525252]">
                        Post-treatment instructions for <strong className="text-[#111111]">{patientName}</strong> ({treatmentName}).
                    </DialogDescription>
                </DialogHeader>

                <div className="py-2 space-y-4">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8]">
                        <div className="flex items-center gap-2 text-sm text-[#404040]">
                            <PhoneOutlinedIcon className="size-4 text-emerald-600" />
                            <span>WhatsApp: <strong className="text-[#111111]">{patientPhone || "No phone provided"}</strong></span>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                            Care Guide
                        </span>
                    </div>

                    {loadingPreview ? (
                        <div className="py-10 flex flex-col items-center justify-center space-y-3">
                            <AutorenewOutlinedIcon className="size-8 text-[#8A5E00] animate-spin" />
                            <p className="text-sm text-[#525252]">Loading tailored care instructions...</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-[#525252] uppercase tracking-wider">
                                    Message Preview
                                </span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleCopy}
                                    className="h-7 text-xs text-[#525252] hover:text-[#111111] hover:bg-[#F5F3EE] gap-1"
                                >
                                    {copied ? <CheckOutlinedIcon className="size-3.5 text-emerald-600" /> : <ContentCopyOutlinedIcon className="size-3.5" />}
                                    {copied ? "Copied" : "Copy Text"}
                                </Button>
                            </div>
                            <div className="max-h-[200px] overflow-y-auto p-3.5 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8] text-xs leading-relaxed text-[#262626] whitespace-pre-wrap font-sans">
                                {message || "Loading precautions..."}
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:justify-end items-center pt-2 border-t border-[#E7E2D8]">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        className="border-[#D6D0C4] text-[#404040] hover:bg-[#F5F3EE]"
                    >
                        Close
                    </Button>

                    {whatsappUrl && (
                        <Button
                            onClick={handleOpenWhatsAppWeb}
                            disabled={loadingPreview || !message}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-2 shadow-sm border-0"
                        >
                            <OpenInNewOutlinedIcon className="size-4" />
                            Open WhatsApp Web
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
