"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import SaveOutlined from "@mui/icons-material/SaveOutlined";
import GridOnOutlined from "@mui/icons-material/GridOnOutlined";
import { fetchApi } from "@/lib/api-client";
import OdontogramChart, { type OdontogramData } from "@/components/admin/OdontogramChart";
import { formatDate } from "@/lib/utils";

interface LatestEditableVisit {
    id: string;
    treatmentName: string;
    startTime: Date | string;
    latestNote?: {
        id: string;
        treatmentDone: string;
        diagnosis?: string | null;
        prescription?: string | null;
        remarks?: string | null;
    } | null;
}

interface PatientOdontogramTabProps {
    patientName: string;
    mergedOdontogram: OdontogramData;
    latestEditableVisit: LatestEditableVisit | null;
    isDoctorView: boolean;
    canEdit: boolean;
    onSaved: () => void;
}

export default function PatientOdontogramTab({
    patientName,
    mergedOdontogram,
    latestEditableVisit,
    isDoctorView,
    canEdit,
    onSaved,
}: PatientOdontogramTabProps) {
    const [chartData, setChartData] = useState<OdontogramData>(mergedOdontogram);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setChartData(mergedOdontogram);
    }, [mergedOdontogram]);

    const markedEntries = Object.entries(chartData).sort(([a], [b]) => Number(a) - Number(b));
    const editable = canEdit && Boolean(latestEditableVisit);

    const handleSave = async () => {
        if (!latestEditableVisit || !editable) return;
        setSaving(true);
        try {
            const payload = JSON.stringify({
                noteId: latestEditableVisit.latestNote?.id || undefined,
                diagnosis: latestEditableVisit.latestNote?.diagnosis || null,
                treatmentDone:
                    latestEditableVisit.latestNote?.treatmentDone ||
                    `${latestEditableVisit.treatmentName} — Dental chart updated`,
                prescription: latestEditableVisit.latestNote?.prescription || null,
                remarks: latestEditableVisit.latestNote?.remarks || null,
                odontogramData: Object.keys(chartData).length > 0 ? chartData : {},
            });

            const res = isDoctorView
                ? await fetch(`/api/doctor/appointments/${latestEditableVisit.id}/notes`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: payload,
                  })
                : await fetchApi(`/api/appointments/${latestEditableVisit.id}/notes`, {
                      method: "POST",
                      credentials: "include",
                      headers: { "Content-Type": "application/json" },
                      body: payload,
                  });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save dental chart.");
            toast.success("Dental chart saved to patient record.");
            onSaved();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Could not save dental chart.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-3xl border border-[#E7E2D8] bg-white shadow-2xs p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0ECE3] pb-4">
                <div className="flex items-start gap-3">
                    <div className="size-10 rounded-2xl bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center shrink-0">
                        <GridOnOutlined sx={{ fontSize: 20 }} />
                    </div>
                    <div>
                        <h2 className="text-base font-black text-[#111111]">
                            32-Tooth Dental Chart (FDI Odontogram)
                        </h2>
                        <p className="text-xs text-[#666666] mt-0.5">
                            {editable && latestEditableVisit
                                ? `Click any tooth to mark Caries, Filling, Crown, RCT, Extraction, or Missing. Saves to ${latestEditableVisit.treatmentName} (${formatDate(latestEditableVisit.startTime)}).`
                                : `Cumulative tooth chart for ${patientName}.`}
                        </p>
                    </div>
                </div>

                {editable && (
                    <button
                        type="button"
                        disabled={saving}
                        onClick={handleSave}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                        <SaveOutlined sx={{ fontSize: 16 }} />
                        <span>{saving ? "Saving chart..." : "Save Dental Chart"}</span>
                    </button>
                )}
            </div>

            <div className="rounded-2xl bg-[#0A0A0A] border border-slate-800 p-4 sm:p-6 overflow-x-auto">
                <div className="min-w-[540px]">
                    <OdontogramChart
                        value={chartData}
                        onChange={setChartData}
                        readOnly={!editable}
                    />
                </div>
            </div>

            {markedEntries.length > 0 ? (
                <div className="space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#666666]">
                        Charted Findings ({markedEntries.length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                        {markedEntries.map(([tooth, issue]) => (
                            <span
                                key={tooth}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FAFAF9] border border-[#E7E2D8] text-xs font-bold text-[#262626]"
                            >
                                <span className="font-mono text-[#8A5E00]">#{tooth}</span>
                                <span className="text-slate-300">·</span>
                                <span>{issue}</span>
                            </span>
                        ))}
                    </div>
                </div>
            ) : (
                <p className="text-xs text-[#666666]">
                    No tooth findings marked yet.{editable ? " Click any tooth above to start charting." : ""}
                </p>
            )}
        </section>
    );
}
