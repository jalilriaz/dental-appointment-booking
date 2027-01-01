"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import WalkInRegistration from "@/components/admin/WalkInRegistration";
import { fetchApi } from "@/lib/api-client";
import type { TreatmentOption } from "@/components/walk-in/types";

interface UnifiedBookingModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    treatments?: TreatmentOption[];
    doctorId?: string;
}

export default function UnifiedBookingModal({
    open,
    onOpenChange,
    treatments: initialTreatments,
    doctorId,
}: UnifiedBookingModalProps) {
    const router = useRouter();
    const [treatments, setTreatments] = useState<TreatmentOption[]>(initialTreatments || []);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open || treatments.length > 0) return;
        let cancelled = false;
        setLoading(true);
        fetchApi("/api/treatments?scope=desk")
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (!cancelled && data?.treatments) {
                    setTreatments(
                        data.treatments.map((t: { id: string; name: string; price: number; durationMin: number }) => ({
                            id: t.id,
                            name: t.name,
                            price: t.price,
                            durationMin: t.durationMin,
                        }))
                    );
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [open, treatments.length]);

    const handleOpenChange = (next: boolean) => {
        onOpenChange(next);
        if (!next) router.refresh();
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="sm:max-w-4xl bg-[#F8FAFC] border-[#E7E2D8] max-h-[92vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-lg font-black text-[#111111]">
                        Book Patient Appointment
                    </DialogTitle>
                    <DialogDescription className="text-xs text-[#666666]">
                        Search registered patients by MRN, phone, or name, or register a new walk-in patient.
                    </DialogDescription>
                </DialogHeader>
                {loading && treatments.length === 0 ? (
                    <div className="py-12 text-center text-xs text-[#666666]">Loading procedures...</div>
                ) : (
                    <WalkInRegistration treatments={treatments} defaultDoctorId={doctorId} />
                )}
            </DialogContent>
        </Dialog>
    );
}
