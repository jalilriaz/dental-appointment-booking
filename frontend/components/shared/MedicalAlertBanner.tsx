"use client";

import WarningAmberOutlined from "@mui/icons-material/WarningAmberOutlined";
import { cn } from "@/lib/utils";

interface MedicalAlertBannerProps {
    alerts?: string | null;
    allergies?: string[] | null;
    medications?: string[] | null;
    variant?: "banner" | "badge";
    className?: string;
    actionSlot?: React.ReactNode;
}

export function isDiabeticAlert(text?: string | null): boolean {
    return Boolean(text && /diabet|sugar/i.test(text));
}

function splitConditions(clean?: string): string[] {
    if (!clean) return [];
    return clean
        .split(/[,;]+/)
        .map((item) => item.trim())
        .filter(Boolean);
}

export default function MedicalAlertBanner({
    alerts,
    allergies,
    medications,
    variant = "banner",
    className,
    actionSlot,
}: MedicalAlertBannerProps) {
    const clean = alerts?.trim();
    const conditionList = splitConditions(clean);
    const allergyList = (allergies || []).map((x) => x.trim()).filter(Boolean);
    const medList = (medications || []).map((x) => x.trim()).filter(Boolean);
    const summaryText = [
        ...conditionList,
        ...allergyList.map((a) => `Allergy: ${a}`),
        ...medList.map((m) => `Med: ${m}`),
    ].join(", ");

    if (variant === "badge") {
        if (!summaryText) return null;
        return (
            <div
                className={cn("flex flex-wrap items-center gap-1 max-w-full", className)}
                title={`Medical History: ${summaryText}`}
            >
                {conditionList.map((cond, idx) => {
                    const isDiabetic = isDiabeticAlert(cond);
                    return (
                        <span
                            key={`${cond}-${idx}`}
                            className={cn(
                                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] border leading-tight",
                                isDiabetic
                                    ? "bg-red-600 text-white border-red-700 font-extrabold shadow-2xs"
                                    : "bg-red-50 text-red-700 border-red-300 font-bold"
                            )}
                        >
                            <WarningAmberOutlined
                                sx={{ fontSize: 11 }}
                                className={cn("shrink-0", isDiabetic ? "text-white" : "text-red-600")}
                            />
                            <span className="whitespace-normal break-words">{cond}</span>
                        </span>
                    );
                })}
                {allergyList.map((a) => (
                    <span
                        key={`alg-${a}`}
                        className="inline-flex items-center gap-1 rounded-md bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800 border border-red-300 leading-tight"
                    >
                        Allergy: {a}
                    </span>
                ))}
                {medList.map((m) => (
                    <span
                        key={`med-${m}`}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300 leading-tight"
                    >
                        Med: {m}
                    </span>
                ))}
            </div>
        );
    }

    if (!summaryText) return null;

    const hasDiabetes = isDiabeticAlert(clean);

    return (
        <div
            role="alert"
            className={cn(
                "rounded-2xl border px-4 py-3 flex items-start justify-between gap-3",
                hasDiabetes
                    ? "border-red-300 bg-red-50/95"
                    : "border-rose-200 bg-rose-50/90",
                className
            )}
        >
            <div className="flex items-start gap-2.5 min-w-0">
                <div
                    className={cn(
                        "size-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5",
                        hasDiabetes
                            ? "bg-red-600 border-red-700 text-white"
                            : "bg-rose-100 border-rose-200 text-rose-700"
                    )}
                >
                    <WarningAmberOutlined sx={{ fontSize: 18 }} />
                </div>
                <div className="min-w-0 space-y-1.5">
                    <p className="text-xs font-bold text-red-950">
                        Medical History, Allergies &amp; Alerts
                    </p>
                    {conditionList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {conditionList.map((cond, idx) => {
                                const isDiabetic = isDiabeticAlert(cond);
                                return (
                                    <span
                                        key={`${cond}-${idx}`}
                                        className={cn(
                                            "px-2.5 py-0.5 rounded-full text-[11px] border",
                                            isDiabetic
                                                ? "bg-red-600 text-white border-red-700 font-extrabold"
                                                : "bg-red-100 text-red-900 border-red-300 font-bold"
                                        )}
                                    >
                                        {cond}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                    {allergyList.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                            {allergyList.map((a) => (
                                <span key={a} className="px-2 py-0.5 rounded-full bg-rose-200/80 text-rose-900 text-[11px] font-semibold">
                                    Allergy: {a}
                                </span>
                            ))}
                        </div>
                    )}
                    {medList.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                            {medList.map((m) => (
                                <span key={m} className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                                    Med: {m}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            {actionSlot && <div className="shrink-0">{actionSlot}</div>}
        </div>
    );
}
