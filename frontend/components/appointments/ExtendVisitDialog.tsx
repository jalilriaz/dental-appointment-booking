"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchApi } from "@/lib/api-client";
import { formatTime } from "@/lib/utils";

export interface ExtendableVisit {
    id: string;
    startTime: string | Date;
    endTime: string | Date;
    patientName: string;
    treatmentName: string;
}

interface Clash {
    startTime: string;
    patientName: string;
}

const QUICK_ADD_MIN = [10, 20, 30];

/** Mounted only while open, so its state starts fresh for each visit. */
export default function ExtendVisitDialog({
    visit,
    onClose,
    onSaved,
}: {
    visit: ExtendableVisit;
    onClose: () => void;
    onSaved: () => void;
}) {
    const bookedMin = Math.round(
        (new Date(visit.endTime).getTime() - new Date(visit.startTime).getTime()) / 60000
    );
    const [length, setLength] = useState(String(bookedMin));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [clashes, setClashes] = useState<Clash[] | null>(null);

    const minutes = Number(length);
    const valid = Number.isInteger(minutes) && minutes >= 5 && minutes <= 240;
    const newEnd = valid ? new Date(new Date(visit.startTime).getTime() + minutes * 60000) : null;

    function choose(value: string) {
        setLength(value);
        setError("");
        setClashes(null);
    }

    async function save(override: boolean) {
        setSaving(true);
        setError("");
        try {
            const res = await fetchApi(`/api/appointments/${visit.id}/duration`, {
                method: "PATCH",
                body: JSON.stringify({ durationMin: minutes, isEmergency: override }),
            });
            const data = await res.json();
            if (res.ok) {
                toast.success(`Visit now ends at ${formatTime(newEnd!)}`);
                onSaved();
                return;
            }
            setError(data.error || "Failed to change the visit length");
            setClashes(data.code === "DOUBLE_BOOKING" ? data.clashes ?? [] : null);
        } catch {
            setError("Something went wrong. Please try again.");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md bg-white border-[#E7E2D8] text-[#111111]">
                <DialogHeader>
                    <DialogTitle className="font-[family-name:var(--font-cinzel)]">Extend visit</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="rounded-2xl border border-[#EADBC1] bg-[#FAFAF9] p-4 text-sm">
                        <p className="font-semibold">{visit.patientName}</p>
                        <p className="text-[#525252]">
                            {visit.treatmentName} · {formatTime(visit.startTime)} to {formatTime(visit.endTime)} ({bookedMin} min)
                        </p>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="visit-length">Total length (minutes)</Label>
                        <div className="flex flex-wrap items-center gap-2">
                            <Input
                                id="visit-length"
                                type="number"
                                min={5}
                                max={240}
                                step={5}
                                value={length}
                                onChange={(e) => choose(e.target.value)}
                                className="w-24"
                            />
                            {QUICK_ADD_MIN.map((add) => (
                                <Button
                                    key={add}
                                    type="button"
                                    variant="outline"
                                    onClick={() => choose(String(Math.min(240, bookedMin + add)))}
                                    className="border-[#EADBC1] text-[#8A5E00] cursor-pointer"
                                >
                                    +{add}
                                </Button>
                            ))}
                        </div>
                        <p className="text-xs text-[#525252]">
                            {newEnd ? `New end time: ${formatTime(newEnd)}` : "Enter a length between 5 and 240 minutes."}
                        </p>
                    </div>

                    {error && (
                        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            <p>{error}</p>
                            {clashes?.map((c) => (
                                <p key={c.startTime} className="font-semibold">
                                    {formatTime(c.startTime)} — {c.patientName}
                                </p>
                            ))}
                        </div>
                    )}

                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
                            Cancel
                        </Button>
                        {clashes ? (
                            <Button type="button" variant="destructive" disabled={saving} onClick={() => save(true)} className="cursor-pointer">
                                Extend anyway
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                disabled={saving || !valid || minutes === bookedMin}
                                onClick={() => save(false)}
                                className="bg-[#111111] text-white hover:bg-[#0A0A0A] cursor-pointer"
                            >
                                {saving ? "Saving..." : "Save"}
                            </Button>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
