"use client";

import React from "react";
import LocalHospitalOutlinedIcon from "@mui/icons-material/LocalHospitalOutlined";
import CheckIcon from "@mui/icons-material/Check";
import { cn } from "@/lib/utils";

export const COMMON_MEDICAL_CONDITIONS = [
    { label: "Diabetes (Sugar)", match: ["diabetes", "diabetic", "sugar"], critical: true },
    { label: "High Blood Pressure (BP)", match: ["blood pressure", "hypertension", "bp"], critical: false },
    { label: "Heart Disease", match: ["heart", "cardiac"], critical: false },
    { label: "Blood Thinners", match: ["blood thinner", "aspirin", "warfarin"], critical: false },
    { label: "Asthma", match: ["asthma"], critical: false },
    { label: "Pregnancy", match: ["pregnan"], critical: false },
    { label: "Hepatitis B/C", match: ["hepatitis"], critical: false },
    { label: "Drug Allergy", match: ["allergy", "allergic"], critical: false },
] as const;

interface MedicalHistoryInputProps {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    helperText?: string;
    compact?: boolean;
    className?: string;
}

function parseParts(raw: string): string[] {
    return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
}

function isConditionActive(raw: string, condition: (typeof COMMON_MEDICAL_CONDITIONS)[number]): boolean {
    const lower = raw.toLowerCase();
    return condition.match.some((kw) => lower.includes(kw));
}

export default function MedicalHistoryInput({
    value,
    onChange,
    label = "Medical History / Conditions (Optional)",
    helperText = "Select any conditions (e.g., Diabetes / Blood Pressure) — highlighted in red for the doctor & desk.",
    compact = false,
    className,
}: MedicalHistoryInputProps) {
    const toggleCondition = (condition: (typeof COMMON_MEDICAL_CONDITIONS)[number]) => {
        const parts = parseParts(value);
        const alreadyActive = isConditionActive(value, condition);

        if (alreadyActive) {
            const remaining = parts.filter(
                (p) => !condition.match.some((kw) => p.toLowerCase().includes(kw))
            );
            onChange(remaining.join(", "));
        } else {
            onChange([...parts, condition.label].join(", "));
        }
    };

    return (
        <div
            className={cn(
                "rounded-xl border border-red-200/80 bg-red-50/40 space-y-2",
                compact ? "p-2.5" : "p-3.5",
                className
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-red-900 flex items-center gap-1.5">
                    <LocalHospitalOutlinedIcon sx={{ fontSize: 15 }} className="text-red-600" />
                    <span>{label}</span>
                </label>
                {value.trim() && (
                    <button
                        type="button"
                        onClick={() => onChange("")}
                        className="text-[10px] font-bold text-slate-500 hover:text-red-700 cursor-pointer"
                    >
                        Clear
                    </button>
                )}
            </div>

            <div className="flex flex-wrap gap-1.5">
                {COMMON_MEDICAL_CONDITIONS.map((cond) => {
                    const active = isConditionActive(value, cond);
                    return (
                        <button
                            key={cond.label}
                            type="button"
                            onClick={() => toggleCondition(cond)}
                            className={cn(
                                "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer",
                                active
                                    ? cond.critical
                                        ? "bg-red-600 text-white border-red-700 shadow-xs"
                                        : "bg-red-100 text-red-800 border-red-400 shadow-2xs"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-red-300 hover:text-red-700"
                            )}
                        >
                            {active && <CheckIcon sx={{ fontSize: 12 }} />}
                            <span>{cond.label}</span>
                        </button>
                    );
                })}
            </div>

            <input
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder="Or type details (e.g. Diabetes Type 2, High BP, Allergic to Penicillin)..."
                maxLength={500}
                className="w-full h-9 px-3 rounded-lg border border-red-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15 font-medium"
            />

            {helperText && (
                <p className="text-[10.5px] text-slate-500 font-medium leading-snug">
                    {helperText}
                </p>
            )}
        </div>
    );
}
