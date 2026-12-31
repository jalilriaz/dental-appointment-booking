"use client";

import React from "react";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import ClearOutlinedIcon from "@mui/icons-material/ClearOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import ChevronRightOutlinedIcon from "@mui/icons-material/ChevronRightOutlined";
import ChevronLeftOutlinedIcon from "@mui/icons-material/ChevronLeftOutlined";
import type { PatientResult } from "./types";

interface PatientDirectorySearchProps {
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    results: PatientResult[];
    searching: boolean;
    totalPatients: number;
    currentPage: number;
    totalPages: number;
    goToPage: (page: number) => void;
    onSelectPatient: (patientId: string) => void;
}

export default function PatientDirectorySearch({
    searchQuery,
    setSearchQuery,
    results,
    searching,
    totalPatients,
    currentPage,
    totalPages,
    goToPage,
    onSelectPatient,
}: PatientDirectorySearchProps) {
    return (
        <div className="space-y-6">
            {/* Box 1: Patient Directory Search */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E7E2D8] shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                        <span className="text-xs font-black text-[#8A5E00] uppercase tracking-wider flex items-center gap-2">
                            <SearchOutlinedIcon sx={{ fontSize: 16 }} />
                            <span>Patient Directory</span>
                        </span>
                        <p className="text-xs text-[#666666] font-medium mt-0.5">
                            Search registered patients by name, phone, or MRN to review clinical history and schedule appointments.
                        </p>
                    </div>
                    <span className="text-xs font-black text-[#8A5E00] bg-[#FFFDF2] px-3.5 py-1 rounded-full border border-[#EADBC1] w-fit shrink-0">
                        {totalPatients} Registered Patients
                    </span>
                </div>

                {/* Search Input Box */}
                <div className="relative">
                    <SearchOutlinedIcon sx={{ fontSize: 18 }} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373]" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by name, phone (03xx / +92), or MRN (1001)..."
                        className="w-full pl-10 pr-9 py-2.5 bg-[#FAFAF9] hover:bg-[#FAFAF9] focus:bg-white border border-[#E7E2D8] rounded-2xl text-xs sm:text-sm text-[#111111] placeholder:text-[#737373] focus:outline-none focus:border-[#CA8A04] focus:ring-2 focus:ring-[#CA8A04]/20 transition-all font-medium"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#525252] p-0.5 cursor-pointer"
                            title="Clear search"
                        >
                            <ClearOutlinedIcon sx={{ fontSize: 16 }} />
                        </button>
                    )}
                    {searching && !searchQuery && (
                        <AutorenewOutlinedIcon sx={{ fontSize: 16 }} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A5E00] animate-spin" />
                    )}
                </div>
            </div>

            {/* Box 2: Registered Patients Responsive Cards */}
            <div className="bg-white rounded-3xl border border-[#E7E2D8] shadow-2xs overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F0ECE3] bg-[#FAFAF9]/70 flex items-center justify-between text-xs text-[#666666] font-semibold">
                    <span className="font-extrabold text-[#404040]">
                        {searchQuery.trim().length >= 2 ? (
                            <>Results for <span className="text-[#8A5E00] font-bold">&quot;{searchQuery}&quot;</span></>
                        ) : (
                            <>Registered Patients Directory</>
                        )}
                    </span>
                    {totalPages > 1 && (
                        <span className="text-[11px] text-[#737373] font-bold">Page {currentPage} of {totalPages}</span>
                    )}
                </div>

                {results.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                        <PersonOutlineOutlinedIcon sx={{ fontSize: 44 }} className="text-slate-300 mx-auto" />
                        <p className="text-base font-black text-[#262626]">
                            {searchQuery.length >= 2 ? "No matching patients" : "No registered patients"}
                        </p>
                        <p className="text-xs text-[#737373] max-w-sm mx-auto">
                            {searchQuery.length >= 2
                                ? "Try searching by phone number (e.g. 03xx or +92) or click '+ Register New Walk-In'."
                                : "Use the '+ Register New Walk-In' tab above to register a new arrival."}
                        </p>
                    </div>
                ) : (
                    <div className="p-4 sm:p-5 lg:p-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {results.map((patient) => {
                                const visitCount = patient._count?.appointments ?? patient.appointments?.length ?? 0;
                                const hasActivePlan = Boolean(patient.patientTreatments && patient.patientTreatments.length > 0);

                                return (
                                    <div
                                        key={patient.id}
                                        onClick={() => onSelectPatient(patient.id)}
                                        className="bg-white rounded-2xl border border-[#E7E2D8] p-4 sm:p-5 hover:border-[#CA8A04] hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer relative"
                                    >
                                        {/* Card Top: Avatar, Name & MRN */}
                                        <div className="space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="size-11 rounded-2xl bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center font-black text-sm shrink-0 group-hover:bg-[#0A0A0A] group-hover:text-white transition-all shadow-2xs">
                                                        {(patient.name || "P").charAt(0).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h4 className="text-sm font-black text-[#111111] group-hover:text-[#111111] transition-colors truncate">
                                                            {patient.name}
                                                        </h4>
                                                        {patient.patientCode ? (
                                                            <span className="inline-block mt-0.5 text-[10px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-[#FEF3C7] text-[#8A5E00] border border-[#EADBC1]">
                                                                MRN #{patient.patientCode}
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] text-[#737373] font-medium">No MRN</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Card Body: Phone, Visits, Channels */}
                                            <div className="space-y-2 text-xs">
                                                <div className="flex items-center justify-between text-[#525252] pt-2 border-t border-[#F0ECE3]">
                                                    <span className="flex items-center gap-1 font-semibold text-[11px] truncate">
                                                        <PhoneOutlinedIcon sx={{ fontSize: 13, color: "#CA8A04" }} />
                                                        <span>{patient.phone || "No phone"}</span>
                                                    </span>
                                                    <span className="font-bold text-[#404040] bg-[#F5F3EE] px-2 py-0.5 rounded-md text-[10px] shrink-0">
                                                        {visitCount} {visitCount === 1 ? "Visit" : "Visits"}
                                                    </span>
                                                </div>

                                                {/* Active Plan Tag */}
                                                {hasActivePlan && (
                                                    <div className="flex items-center gap-1 text-[10px] font-black text-[#8A5E00] bg-[#FFFDF2] px-2 py-1 rounded-lg border border-[#EADBC1]/70">
                                                        <AutoAwesomeOutlinedIcon sx={{ fontSize: 11 }} />
                                                        <span className="truncate">Active Plan: {patient.patientTreatments![0].treatment.name}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Card Footer: Action Button */}
                                        <div className="mt-4 pt-3 border-t border-[#F0ECE3] flex items-center justify-between">
                                            <span className="text-[11px] font-extrabold text-[#8A5E00] group-hover:text-[#111111] flex items-center gap-1">
                                                <EventAvailableOutlinedIcon sx={{ fontSize: 14 }} />
                                                <span>Schedule Appointment</span>
                                            </span>
                                            <ChevronRightOutlinedIcon
                                                sx={{ fontSize: 16 }}
                                                className="text-slate-300 group-hover:text-[#111111] group-hover:translate-x-0.5 transition-all"
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Pagination Bar */}
                {totalPages > 1 && (
                    <div className="px-5 py-3.5 border-t border-[#F0ECE3] bg-[#FAFAF9] flex items-center justify-between text-xs font-bold text-[#404040]">
                        <button
                            type="button"
                            onClick={() => goToPage(currentPage - 1)}
                            disabled={currentPage <= 1}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
                        >
                            <ChevronLeftOutlinedIcon sx={{ fontSize: 14 }} />
                            <span>Prev</span>
                        </button>

                        <span className="text-[11px] font-bold text-[#666666]">
                            Page {currentPage} of {totalPages}
                        </span>

                        <button
                            type="button"
                            onClick={() => goToPage(currentPage + 1)}
                            disabled={currentPage >= totalPages}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E7E2D8] bg-white hover:bg-[#FAFAF9] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer shadow-2xs"
                        >
                            <span>Next</span>
                            <ChevronRightOutlinedIcon sx={{ fontSize: 14 }} />
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
