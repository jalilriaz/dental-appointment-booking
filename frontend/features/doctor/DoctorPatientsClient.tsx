"use client";

import { useMemo, useState } from "react";
import { formatKarachiDate } from "@/lib/format";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/admin/shared";
import MedicalAlertBanner, { isDiabeticAlert } from "@/components/shared/MedicalAlertBanner";
import SchedulePatientSessionDialog from "@/components/shared/SchedulePatientSessionDialog";
import ServerPaginationBar from "@/features/reports/ServerPaginationBar";

interface DoctorPatientRow {
    id: string;
    name: string;
    phone: string | null;
    patientCode: number | null;
    medicalAlerts: string | null;
    appointmentCount: number;
    lastVisit: string | null;
}

export default function DoctorPatientsClient({
    patients,
    doctorId,
    doctorName,
}: {
    patients: DoctorPatientRow[];
    doctorId: string;
    doctorName: string;
}) {
    const router = useRouter();
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);
    const [schedulePatient, setSchedulePatient] = useState<DoctorPatientRow | null>(null);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return patients;
        return patients.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                (p.phone || "").toLowerCase().includes(q) ||
                (p.medicalAlerts || "").toLowerCase().includes(q) ||
                String(p.patientCode || "").includes(q)
        );
    }, [patients, query]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
        <div className="space-y-6">
            <PageHeader
                title="My Patients"
                subtitle="Patients assigned to you or with appointments under your care."
            />

            <div className="bg-white rounded-2xl border border-[#E7E2D8] p-4">
                <input
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(1);
                    }}
                    placeholder="Search by patient name, phone, medical condition, or patient code..."
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E7E2D8] text-xs"
                />
            </div>

            <div className="bg-white rounded-2xl border border-[#E7E2D8] overflow-hidden">
                <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-[#FAFAF9] border-b border-[#E7E2D8] text-[10px] uppercase text-[#666666]">
                        <tr>
                            <th className="px-4 py-3">Patient</th>
                            <th className="px-4 py-3">Phone</th>
                            <th className="px-4 py-3">Medical History</th>
                            <th className="px-4 py-3">Visits</th>
                            <th className="px-4 py-3">Last Visit</th>
                            <th className="px-4 py-3 text-right">Chart</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE3]">
                        {paged.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-4 py-8 text-center text-[#737373]">
                                    No patients found.
                                </td>
                            </tr>
                        ) : (
                            paged.map((p) => (
                                <tr
                                    key={p.id}
                                    className={`hover:bg-[#FAFAF9]/70 ${isDiabeticAlert(p.medicalAlerts) ? "border-l-4 border-l-red-600 bg-red-50/20" : ""}`}
                                >
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-[#111111]">{p.name}</div>
                                        {p.patientCode && <div className="text-[10px] text-[#737373]">#{p.patientCode}</div>}
                                    </td>
                                    <td className="px-4 py-3 text-[#525252]">{p.phone || "—"}</td>
                                    <td className="px-4 py-3">
                                        {p.medicalAlerts ? (
                                            <MedicalAlertBanner variant="badge" alerts={p.medicalAlerts} />
                                        ) : (
                                            <span className="text-[#737373]">None</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-[#404040]">{p.appointmentCount}</td>
                                    <td className="px-4 py-3 text-[#666666]">
                                        {p.lastVisit ? formatKarachiDate(p.lastVisit, "medium") : "—"}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setSchedulePatient(p)}
                                                className="px-2.5 py-1.5 rounded-lg border border-[#EADBC1] bg-[#FFFDF2] hover:bg-[#FEF3C7] text-[#8A5E00] font-bold cursor-pointer"
                                            >
                                                + Schedule
                                            </button>
                                            <Link
                                                href={`/doctor/patients/${p.id}`}
                                                className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] font-bold"
                                            >
                                                Open Chart
                                            </Link>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
                </div>
                <ServerPaginationBar
                    page={safePage}
                    pageSize={pageSize}
                    total={filtered.length}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    onPageSizeChange={(sz) => {
                        setPageSize(sz);
                        setPage(1);
                    }}
                />
            </div>

            {schedulePatient && (
                <SchedulePatientSessionDialog
                    open={Boolean(schedulePatient)}
                    onOpenChange={(open) => {
                        if (!open) setSchedulePatient(null);
                    }}
                    patient={{
                        id: schedulePatient.id,
                        name: schedulePatient.name,
                        phone: schedulePatient.phone || "",
                        patientCode: schedulePatient.patientCode,
                    }}
                    lockedDoctorId={doctorId}
                    lockedDoctorName={doctorName}
                    onSuccess={() => {
                        setSchedulePatient(null);
                        router.refresh();
                    }}
                />
            )}
        </div>
    );
}
