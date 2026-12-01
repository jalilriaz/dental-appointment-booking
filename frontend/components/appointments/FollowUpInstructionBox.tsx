"use client";

import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { fetchApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

const followUpSchema = z.object({
    followUpInstruction: z
        .string()
        .trim()
        .max(200, "Follow-up instruction must be 200 characters or less."),
});

interface FollowUpInstructionBoxProps {
    appointmentId: string;
    initialValue?: string | null;
    canEdit: boolean;
    onSaved?: (nextValue: string | null) => void;
}

export default function FollowUpInstructionBox({
    appointmentId,
    initialValue,
    canEdit,
    onSaved,
}: FollowUpInstructionBoxProps) {
    const [value, setValue] = useState(initialValue || "");
    const [saving, setSaving] = useState(false);

    if (!canEdit && !initialValue) {
        return null;
    }

    const handleSave = async () => {
        const parsed = followUpSchema.safeParse({ followUpInstruction: value });
        if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message || "Invalid follow-up instruction");
            return;
        }
        setSaving(true);
        try {
            const res = await fetchApi(`/api/appointments/${appointmentId}/follow-up`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ followUpInstruction: parsed.data.followUpInstruction || null }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast.error(data.error || "Failed to save follow-up instruction");
                return;
            }
            const nextVal = data.appointment?.followUpInstruction ?? null;
            setValue(nextVal || "");
            onSaved?.(nextVal);
            toast.success("Follow-up instruction saved");
        } catch {
            toast.error("Failed to save follow-up instruction");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Follow-Up Instruction
                </p>
                {canEdit && (
                    <span className="text-[11px] font-medium text-slate-500">
                        {value.length}/200
                    </span>
                )}
            </div>
            {canEdit ? (
                <>
                    <textarea
                        value={value}
                        maxLength={200}
                        rows={2}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder="e.g. Schedule crown prep in 2 weeks (no diagnosis)"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 outline-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-600">
                            Visible to reception. Do not include diagnosis or medical details.
                        </p>
                        <Button
                            type="button"
                            size="sm"
                            disabled={saving}
                            onClick={handleSave}
                            className="h-7 px-3 text-xs bg-teal-600 hover:bg-teal-700 text-white"
                        >
                            {saving ? "Saving..." : "Save"}
                        </Button>
                    </div>
                </>
            ) : (
                <p className="text-xs font-medium text-slate-800 break-words">{initialValue}</p>
            )}
        </div>
    );
}
