"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/shared";

interface DoctorPatientRow {
    id: string;
    name: string;
    phone: string | null;
    patientCode: number | null;
    medicalAlerts: string | null;
    appointmentCount: number;
    lastVisit: string | null;
}

export default function DoctorPatientsClient({ patients }: { patients: DoctorPatientRow[] }) {
    const [query, setQuery] = useState("");

    const filtered = patients.filter((p) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return (
            p.name.toLowerCase().includes(q) ||
            (p.phone || "").toLowerCase().includes(q) ||
            String(p.patientCode || "").includes(q)
        );
    });

    return (
        <div className="space-y-6">
            <PageHeader
                title="My Patients"
                subtitle="Patients assigned to you or with appointments under your care."
            />

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
                <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by patient name, phone, or patient code..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Patient</th>
                            <th className="px-4 py-3">Phone</th>
                            <th className="px-4 py-3">Medical Alerts</th>
                            <th className="px-4 py-3">Visits</th>
                            <th className="px-4 py-3">Last Visit</th>
                            <th className="px-4 py-3 text-right">Chart</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {filtered.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                    No patients found.
                                </td>
                            </tr>
                        ) : (
                            filtered.map((p) => (
                                <tr key={p.id} className="hover:bg-slate-50/70">
                                    <td className="px-4 py-3">
                                        <div className="font-bold text-slate-900">{p.name}</div>
                                        {p.patientCode && <div className="text-[10px] text-slate-400">#{p.patientCode}</div>}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">{p.phone || "—"}</td>
                                    <td className="px-4 py-3">
                                        {p.medicalAlerts ? (
                                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">{p.medicalAlerts}</span>
                                        ) : (
                                            <span className="text-slate-400">None</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-semibold text-slate-700">{p.appointmentCount}</td>
                                    <td className="px-4 py-3 text-slate-500">
                                        {p.lastVisit ? new Date(p.lastVisit).toLocaleDateString() : "—"}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <Link
                                            href={`/doctor/patients/${p.id}`}
                                            className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold"
                                        >
                                            Open Chart
                                        </Link>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
