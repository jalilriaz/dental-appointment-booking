"use client";

import { useState, useEffect, useCallback, useMemo, FormEvent } from "react";
import { useRouter } from "next/navigation";
import DirectionsWalkOutlinedIcon from "@mui/icons-material/DirectionsWalkOutlined";
import ErrorOutlineOutlinedIcon from "@mui/icons-material/ErrorOutlineOutlined";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";

import { fetchApi } from "@/lib/api-client";
import { isSundayInKarachi } from "@/lib/timezone";
import { PremiumLoader } from "@/components/ui/premium-loader";

import PatientDirectorySearch from "./PatientDirectorySearch";
import PatientDossierHeader from "./PatientDossierHeader";
import ActivePlanBanner from "./ActivePlanBanner";
import WalkInBookingForm from "./WalkInBookingForm";
import PatientHistoryTimeline from "./PatientHistoryTimeline";

import type {
    TreatmentOption,
    PatientResult,
    PatientHistory,
    BookingForm,
    SuccessData,
} from "./types";

interface RegisteredPatientWorkspaceProps {
    treatments: TreatmentOption[];
    onSuccess: (data: SuccessData) => void;
    defaultDoctorId?: string;
}

export function getChannelBadge() {
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#F5F3EE] text-[#262626] border border-[#E7E2D8] shadow-2xs">
            <DirectionsWalkOutlinedIcon sx={{ fontSize: 13, color: "#8A5E00" }} />
            <span>Walk-In Desk</span>
        </span>
    );
}

function SundayWarning({ date }: { date: string }) {
    if (!date || !isSundayInKarachi(date)) return null;
    return (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            <span>Clinic is closed on Sundays for scheduled appointments.</span>
        </div>
    );
}

export default function RegisteredPatientWorkspace({
    treatments,
    onSuccess,
    defaultDoctorId,
}: RegisteredPatientWorkspaceProps) {
    const [searchQuery, setSearchQuery] = useState("");
    const [results, setResults] = useState<PatientResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalPatients, setTotalPatients] = useState(0);

    // Active Selection State
    const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
    const [history, setHistory] = useState<PatientHistory | null>(null);
    const [loadingHistory, setLoadingHistory] = useState(false);

    // Booking State
    const [bookingForm, setBookingForm] = useState<BookingForm>({
        doctorId: defaultDoctorId,
        date: "",
        time: "",
        treatmentId: "",
        notes: "",
    });
    const [booking, setBooking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeDetailTab, setActiveDetailTab] = useState<"book" | "history">("book");
    const router = useRouter();

    // Fetch patient directory with phone normalization
    const fetchPatients = useCallback(async (q: string, page: number) => {
        setSearching(true);
        try {
            const res = await fetchApi(`/api/admin/walk-in/search?q=${encodeURIComponent(q)}&page=${page}&limit=12`);
            if (res.ok) {
                const data = await res.json();
                setResults(data.patients || []);
                setTotalPages(Math.max(1, Number(data.totalPages ?? data.pagination?.totalPages ?? 1)));
                setTotalPatients(data.total ?? data.pagination?.total ?? 0);
            }
        } catch (err) {
            console.error("Patient search error:", err);
        } finally {
            setSearching(false);
        }
    }, []);

    // Each procedure starts at its own length; held here so it survives switching tabs
    const procedureLength = treatments.find((t) => t.id === bookingForm.treatmentId)?.durationMin;
    useEffect(() => {
        if (procedureLength) setBookingForm((p) => ({ ...p, durationMin: procedureLength }));
    }, [bookingForm.treatmentId, procedureLength]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            fetchPatients(searchQuery, currentPage);
        }, 300);
        return () => clearTimeout(timeout);
    }, [searchQuery, currentPage, fetchPatients]);

    const goToPage = (p: number) => {
        if (p >= 1 && p <= totalPages) {
            setCurrentPage(p);
        }
    };

    // Load Patient Clinical History
    const loadHistory = async (patientId: string) => {
        setSelectedPatientId(patientId);
        setLoadingHistory(true);
        setError(null);
        try {
            const res = await fetchApi(`/api/patients/${patientId}/history`);
            if (res.ok) {
                const data: PatientHistory = await res.json();
                setHistory(data);

                // Auto-fill active plan & existing medical alerts if available
                const activePlan = data.plans?.find((p) => p.takesFurtherVisits);
                if (activePlan) {
                    setBookingForm((prev) => ({
                        ...prev,
                        treatmentId: activePlan.treatment.id,
                        patientTreatmentId: activePlan.id,
                        medicalAlerts: data.patient?.medicalAlerts || "",
                    }));
                } else {
                    setBookingForm((prev) => ({
                        ...prev,
                        // Staff must choose, so a rushed booking cannot go in with the wrong procedure
                        treatmentId: "",
                        durationMin: undefined,
                        patientTreatmentId: undefined,
                        medicalAlerts: data.patient?.medicalAlerts || "",
                    }));
                }
            } else {
                throw new Error("Failed to load patient history");
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Error loading patient dossier");
        } finally {
            setLoadingHistory(false);
        }
    };

    // Clear selection
    const handleClearSelection = () => {
        setSelectedPatientId(null);
        setHistory(null);
        setBookingForm({
            date: "",
            time: "",
            treatmentId: "",
            notes: "",
            patientTreatmentId: undefined,
            doctorId: defaultDoctorId,
        });
    };

    // Handle Appointment Booking
    const handleBook = async (e: FormEvent) => {
        e.preventDefault();
        if (!selectedPatientId) return;
        setBooking(true);
        setError(null);

        try {
            const res = await fetchApi("/api/admin/walk-in", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: selectedPatientId,
                    date: bookingForm.date,
                    time: bookingForm.time,
                    durationMin: bookingForm.durationMin ?? 10,
                    doctorId: bookingForm.doctorId || undefined,
                    treatmentId: bookingForm.treatmentId,
                    patientTreatmentId: bookingForm.patientTreatmentId,
                    medicalAlerts: bookingForm.medicalAlerts ?? "",
                    notes: bookingForm.notes || undefined,
                    isEmergency: Boolean(bookingForm.isEmergency),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to book appointment");

            onSuccess(data);
            router.refresh();

            // Refresh patient's dossier so the newly booked appointment is reflected
            await loadHistory(selectedPatientId);
            setBookingForm((prev) => ({
                date: "",
                time: "",
                durationMin: 10,
                treatmentId: "",
                notes: "",
                patientTreatmentId: undefined,
                doctorId: defaultDoctorId,
                isEmergency: false,
                // Keep the alerts just reloaded from the record
                medicalAlerts: prev.medicalAlerts,
            }));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong while booking");
        } finally {
            setBooking(false);
        }
    };

    // Selected Patient Object
    const currentPatient = useMemo(() => {
        if (!selectedPatientId) return null;
        return results.find((p) => p.id === selectedPatientId) || (history?.patient ? { ...history.patient, _count: { appointments: history.appointments?.length || 0 } } : null);
    }, [selectedPatientId, results, history]);

    // Unique channels patient has used across their entire history
    const patientAllChannels = useMemo(() => {
        if (!history?.appointments) return [];
        return Array.from(new Set(history.appointments.map((a) => a.bookedBy).filter(Boolean))) as string[];
    }, [history]);

    return (
        <div className="space-y-6">
            {/* Error Notification */}
            {error && (
                <div className="bg-red-50 border border-red-200/80 rounded-2xl px-5 py-4 flex items-start gap-3.5 shadow-2xs">
                    <ErrorOutlineOutlinedIcon sx={{ fontSize: 20 }} className="text-red-600 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-red-900 uppercase tracking-wide">Intake Alert</p>
                        <p className="text-xs text-red-700 font-medium mt-0.5">{error}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setError(null)}
                        className="text-red-400 hover:text-red-700 p-1 rounded-lg transition-colors cursor-pointer"
                        title="Dismiss alert"
                    >
                        <CloseOutlinedIcon sx={{ fontSize: 16 }} />
                    </button>
                </div>
            )}

            {/* CONDITIONAL FULL-WIDTH WORKSPACE */}
            {!selectedPatientId ? (
                <PatientDirectorySearch
                    searchQuery={searchQuery}
                    setSearchQuery={(q) => { setSearchQuery(q); setCurrentPage(1); }}
                    results={results}
                    searching={searching}
                    totalPatients={totalPatients}
                    currentPage={currentPage}
                    totalPages={totalPages}
                    goToPage={goToPage}
                    onSelectPatient={loadHistory}
                />
            ) : (
                /* SELECTED PATIENT DOSSIER & FAST BOOKING STUDIO */
                <div className="space-y-5 animate-fade-in">
                    {loadingHistory ? (
                        <div className="bg-white rounded-3xl border border-[#E7E2D8] p-16 text-center shadow-2xs space-y-3">
                            <AutorenewOutlinedIcon sx={{ fontSize: 32 }} className="text-[#8A5E00] animate-spin mx-auto" />
                            <p className="text-sm font-extrabold text-[#111111]">Loading Clinical Records...</p>
                            <p className="text-xs text-[#737373]">Retrieving patient treatment history and clinical profile.</p>
                        </div>
                    ) : history && currentPatient ? (
                        <div className="space-y-5">
                            {/* 1. Patient Dossier Header */}
                            <PatientDossierHeader
                                patient={history.patient}
                                visitsCount={history.appointments?.length || 0}
                                patientAllChannels={patientAllChannels}
                                channelBadgeRenderer={getChannelBadge}
                                onClearSelection={handleClearSelection}
                            />

                            {/* 2. Active Multi-Session Treatment Plans Banner */}
                            <ActivePlanBanner plans={history.plans} />

                            {/* 3. Segmented Action Switcher Tabs */}
                            <div className="flex items-center gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setActiveDetailTab("book")}
                                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                                        activeDetailTab === "book"
                                            ? "bg-[#0A0A0A] text-[#FFD700] shadow-xs"
                                            : "bg-white text-[#525252] hover:text-[#111111] border border-[#E7E2D8]"
                                    }`}
                                >
                                    <EventAvailableOutlinedIcon sx={{ fontSize: 15 }} />
                                    <span>Schedule Appointment</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setActiveDetailTab("history")}
                                    className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                                        activeDetailTab === "history"
                                            ? "bg-[#0A0A0A] text-[#FFD700] shadow-xs"
                                            : "bg-white text-[#525252] hover:text-[#111111] border border-[#E7E2D8]"
                                    }`}
                                >
                                    <HistoryOutlinedIcon sx={{ fontSize: 15 }} />
                                    <span>Visit History ({(history.appointments || []).length})</span>
                                </button>
                            </div>

                            {/* 4. Sub-Panel Switcher */}
                            {activeDetailTab === "book" ? (
                                <WalkInBookingForm
                                    patientName={history.patient.name}
                                    treatments={treatments}
                                    bookingForm={bookingForm}
                                    setBookingForm={setBookingForm}
                                    booking={booking}
                                    onSubmit={handleBook}
                                    sundayWarningRenderer={(d) => <SundayWarning date={d} />}
                                    isSundayChecker={isSundayInKarachi}
                                />
                            ) : (
                                <PatientHistoryTimeline
                                    appointments={history.appointments || []}
                                    channelBadgeRenderer={getChannelBadge}
                                />
                            )}
                        </div>
                    ) : null}
                </div>
            )}

            {booking && <PremiumLoader text="Securing operatory appointment slot..." variant="full" />}
        </div>
    );
}
