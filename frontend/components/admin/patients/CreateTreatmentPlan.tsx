"use client";
import { fetchApi } from "@/lib/api-client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { SELECTABLE_PAYMENT_METHODS } from "@/lib/constants/payment-methods";

import type { Treatment } from "@/lib/types";

interface CreateTreatmentPlanProps {
    patientId: string;
    availableTreatments: Treatment[];
    onSuccess?: () => void;
    customTrigger?: React.ReactNode;
}

export default function CreateTreatmentPlan({ patientId, availableTreatments, onSuccess, customTrigger }: CreateTreatmentPlanProps) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const [selectedTreatmentId, setSelectedTreatmentId] = useState("");
    const [totalCost, setTotalCost] = useState("");
    const [initialPayment, setInitialPayment] = useState("");
    const [method, setMethod] = useState("CASH");

    // Auto-fill total cost when a treatment is selected
    const handleTreatmentSelect = (id: string) => {
        setSelectedTreatmentId(id);
        const treatment = availableTreatments.find(t => t.id === id);
        if (treatment && treatment.price > 0) {
            setTotalCost(treatment.price.toString());
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!selectedTreatmentId || !totalCost) {
            toast.error("Please fill in all required fields");
            return;
        }

        try {
            setIsLoading(true);
            const res = await fetchApi("/api/patient-treatments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId,
                    treatmentId: selectedTreatmentId,
                    totalCost: Number(totalCost),
                    initialPayment: initialPayment ? Number(initialPayment) : 0,
                    method,
                }),
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || "Failed to create treatment plan");
            }

            toast.success("Treatment plan created successfully!");
            setOpen(false);

            // Reset form
            setSelectedTreatmentId("");
            setTotalCost("");
            setInitialPayment("");
            setMethod("CASH");

            router.refresh();
            onSuccess?.();
        } catch (error: any) {
            toast.error(error.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {customTrigger ? (
                <DialogTrigger asChild>
                    {customTrigger}
                </DialogTrigger>
            ) : (
                <DialogTrigger asChild>
                    <Button className="gap-2 bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold rounded-xl shadow-xs transition-premium active:scale-95">
                        <AddOutlinedIcon className="size-4" />
                        New Treatment Plan
                    </Button>
                </DialogTrigger>
            )}
            <DialogContent className="sm:max-w-[440px] bg-white border border-[#E7E2D8] text-[#111111] shadow-2xl rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="text-xl font-bold text-[#111111]">Create Treatment Plan</DialogTitle>
                    <DialogDescription className="text-[#666666] font-medium">
                        Set up a new long-term treatment plan (e.g., Braces, Implants) for this patient.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="treatment" className="text-xs font-bold text-[#404040] uppercase tracking-wider">Select Treatment *</Label>
                        <Select
                            value={selectedTreatmentId}
                            onValueChange={handleTreatmentSelect}
                        >
                            <SelectTrigger id="treatment" className="bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] rounded-xl focus:border-[#CA8A04] focus:ring-[#CA8A04]/20">
                                <SelectValue placeholder="Select a treatment" />
                            </SelectTrigger>
                            <SelectContent className="bg-white border-[#E7E2D8] text-[#111111] shadow-xl rounded-xl">
                                {availableTreatments.map((t) => (
                                    <SelectItem key={t.id} value={t.id}>
                                        {t.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="totalCost" className="text-xs font-bold text-[#404040] uppercase tracking-wider">Agreed Total Cost (PKR) *</Label>
                        <Input
                            id="totalCost"
                            type="number"
                            min="0"
                            placeholder="e.g. 110000"
                            value={totalCost}
                            onChange={(e) => setTotalCost(e.target.value)}
                            className="bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] rounded-xl focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 placeholder:text-[#737373]"
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="initialPayment" className="text-xs font-bold text-[#404040] uppercase tracking-wider">Down Payment Today (PKR)</Label>
                        <Input
                            id="initialPayment"
                            type="number"
                            min="0"
                            placeholder="e.g. 30000"
                            value={initialPayment}
                            onChange={(e) => setInitialPayment(e.target.value)}
                            className="bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] rounded-xl focus:border-[#CA8A04] focus:ring-[#CA8A04]/20 placeholder:text-[#737373]"
                        />
                    </div>

                    {Number(initialPayment) > 0 && (
                        <div className="space-y-1.5 pt-1 animate-in fade-in zoom-in-95 duration-200">
                            <Label htmlFor="method" className="text-xs font-bold text-[#404040] uppercase tracking-wider">Payment Method</Label>
                            <Select value={method} onValueChange={setMethod}>
                                <SelectTrigger className="bg-[#FAFAF9] border-[#E7E2D8] text-[#111111] rounded-xl focus:border-[#CA8A04] focus:ring-[#CA8A04]/20">
                                    <SelectValue placeholder="Select method" />
                                </SelectTrigger>
                                <SelectContent className="bg-white border-[#E7E2D8] text-[#111111] shadow-xl rounded-xl">
                                    {SELECTABLE_PAYMENT_METHODS.map((m) => (
                                        <SelectItem key={m.value} value={m.value}>
                                            {m.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <DialogFooter className="pt-4 gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="border-[#E7E2D8] bg-[#F5F3EE] hover:bg-[#E7E2D8] text-[#262626] font-semibold rounded-xl"
                            disabled={isLoading}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            className="bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-semibold rounded-xl shadow-xs"
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <>
                                    <AutorenewOutlinedIcon className="mr-2 h-4 w-4 animate-spin" />
                                    Creating...
                                </>
                            ) : (
                                "Create Plan"
                            )}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
