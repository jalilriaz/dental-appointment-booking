"use client";

import { useState } from "react";
import FolderOutlined from "@mui/icons-material/FolderOutlined";
import HistoryEduOutlined from "@mui/icons-material/HistoryEduOutlined";
import CompareOutlined from "@mui/icons-material/CompareOutlined";
import MedicationOutlined from "@mui/icons-material/MedicationOutlined";
import PatientFilesSection from "./PatientFilesSection";
import ConsentFormsSection from "./ConsentFormsSection";
import BeforeAfterSection from "./BeforeAfterSection";
import PrescriptionsSection from "./PrescriptionsSection";
import type {
    BeforeAfterRow,
    ClinicHeaderInfo,
    ConsentFormRow,
    PatientFileRow,
    PrescriptionRow,
} from "./types";

type SubTab = "files" | "consents" | "beforeAfter" | "prescriptions";

interface Props {
    patientId: string;
    patientName: string;
    patientCode: number | null;
    patientPhone: string | null;
    allergies: string[];
    isAdmin: boolean;
    /** Deleting files and publishing photos are admin only */
    isStrictAdmin: boolean;
    canSignConsents: boolean;
    clinicInfo: ClinicHeaderInfo;
    files: PatientFileRow[];
    consents: ConsentFormRow[];
    beforeAfterPhotos: BeforeAfterRow[];
    prescriptions: PrescriptionRow[];
}

export default function PatientClinicalWorkspace(props: Props) {
    const [tab, setTab] = useState<SubTab>(props.isAdmin ? "files" : "consents");

    const tabs: Array<{ id: SubTab; label: string; count: number; icon: React.ReactNode }> = [
        { id: "files", label: "Files & X-rays", count: props.files.length, icon: <FolderOutlined sx={{ fontSize: 15 }} /> },
        { id: "consents", label: "Consent forms", count: props.consents.length, icon: <HistoryEduOutlined sx={{ fontSize: 15 }} /> },
        { id: "beforeAfter", label: "Before / After", count: props.beforeAfterPhotos.length, icon: <CompareOutlined sx={{ fontSize: 15 }} /> },
        { id: "prescriptions", label: "Prescriptions", count: props.prescriptions.length, icon: <MedicationOutlined sx={{ fontSize: 15 }} /> },
    ];

    return (
        <section className="rounded-2xl border border-[#E7E2D8] bg-white shadow-sm p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE3] pb-3">
                <div>
                    <h2 className="text-sm font-bold text-[#111111]">Clinical records &amp; prescriptions</h2>
                    <p className="text-xs text-[#666666]">Encrypted X-rays, signed consents, clinical photos, and printable Rx slips</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {tabs.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => setTab(item.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                tab === item.id
                                    ? "bg-[#0A0A0A] text-[#FFD700] shadow-xs"
                                    : "bg-[#F5F3EE] text-[#525252] hover:bg-[#E7E2D8]"
                            }`}
                        >
                            {item.icon}
                            <span>{item.label}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[10px] ${tab === item.id ? "bg-[#111111] text-[#FFD700]" : "bg-white text-[#525252]"}`}>
                                {item.count}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {tab === "files" && (
                <PatientFilesSection patientId={props.patientId} isAdmin={props.isAdmin} canDelete={props.isStrictAdmin} initialFiles={props.files} />
            )}
            {tab === "consents" && (
                <ConsentFormsSection patientId={props.patientId} patientName={props.patientName} initialConsents={props.consents} canSign={props.canSignConsents} />
            )}
            {tab === "beforeAfter" && (
                <BeforeAfterSection patientId={props.patientId} isAdmin={props.isAdmin} canPublish={props.isStrictAdmin} initialPhotos={props.beforeAfterPhotos} />
            )}
            {tab === "prescriptions" && (
                <PrescriptionsSection
                    patientId={props.patientId}
                    patientName={props.patientName}
                    patientCode={props.patientCode}
                    patientPhone={props.patientPhone}
                    allergies={props.allergies}
                    isAdmin={props.isAdmin}
                    clinicInfo={props.clinicInfo}
                    initialPrescriptions={props.prescriptions}
                />
            )}
        </section>
    );
}
