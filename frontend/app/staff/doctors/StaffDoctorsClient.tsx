"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { fetchApi } from "@/lib/api-client";
import {
  MedicalServicesOutlined,
  AccessTimeOutlined,
  CalendarMonthOutlined,
  ChairOutlined,
  RefreshOutlined,
  BadgeOutlined,
  CheckCircleOutlineOutlined,
  EventBusyOutlined,
} from "@mui/icons-material";
import UnifiedBookingModal from "@/components/staff/UnifiedBookingModal";

interface StaffDoctorRow {
  id: string;
  name: string;
  role: string;
  pmdcReg?: string | null;
  qualifications: string;
  experience: string;
  specialty: string;
  operatory: string;
  schedule: string;
  workStart?: string;
  workEnd?: string;
  workingDays?: string;
  breakStart?: string | null;
  breakEnd?: string | null;
  consultationFee: number;
  image: string | null;
  isLead: boolean;
  isActive: boolean;
  unavailableFrom?: string | null;
  unavailableTo?: string | null;
  unavailableReason?: string | null;
  _count?: { appointments: number };
}

export default function StaffDoctorsClient({
  initialDoctors = [],
  initialTodayCounts = {},
}: {
  initialDoctors?: StaffDoctorRow[];
  initialTodayCounts?: Record<string, number>;
} = {}) {
  const [doctors, setDoctors] = useState<StaffDoctorRow[]>(initialDoctors);
  const [todayCounts, setTodayCounts] = useState<Record<string, number>>(initialTodayCounts);
  const [loading, setLoading] = useState(initialDoctors.length === 0);
  const [bookingDoctorId, setBookingDoctorId] = useState<string | undefined>(undefined);
  const [bookModalOpen, setBookModalOpen] = useState(false);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    try {
      const [docRes, todayRes] = await Promise.all([
        fetchApi("/api/doctors/admin/all"),
        fetchApi("/api/appointments/today"),
      ]);

      if (docRes.ok) {
        const docData = await docRes.json();
        setDoctors((docData.doctors || []).filter((d: StaffDoctorRow) => d.isActive));
      }

      if (todayRes.ok) {
        const todayData = await todayRes.json();
        const counts: Record<string, number> = {};
        for (const apt of todayData.appointments || []) {
          const dId = apt.doctor?.id;
          if (dId) counts[dId] = (counts[dId] || 0) + 1;
        }
        setTodayCounts(counts);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialDoctors.length === 0) {
      loadDoctors();
    }
  }, [initialDoctors.length, loadDoctors]);

  const now = new Date();
  const isOnLeaveToday = (doc: StaffDoctorRow) => {
    if (!doc.unavailableFrom || !doc.unavailableTo) return false;
    return new Date(doc.unavailableFrom) <= now && new Date(doc.unavailableTo) >= now;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
            Doctors on Duty
          </h1>
          <p className="text-xs text-[#666666] mt-0.5">
            Live roster of all active doctors, shift schedules, today&apos;s load, and quick booking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDoctors}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E7E2D8] hover:bg-[#FAFAF9] text-xs font-bold text-[#404040] cursor-pointer"
          >
            <RefreshOutlined sx={{ fontSize: 16 }} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          <Link
            href="/staff/appointments"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A0A0A] hover:bg-black text-xs font-bold text-white"
          >
            <CalendarMonthOutlined sx={{ fontSize: 16 }} />
            <span>All Appointments</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 rounded-2xl bg-white border border-[#E7E2D8] animate-pulse" />
          ))}
        </div>
      ) : doctors.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7E2D8] p-8 text-center text-xs text-[#666666]">
          No active doctors found. Ask an administrator to add doctors in Admin → Doctors.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {doctors.map((doc) => {
            const onLeave = isOnLeaveToday(doc);
            const todayLoad = todayCounts[doc.id] || 0;
            return (
              <div
                key={doc.id}
                className="bg-white rounded-2xl border border-[#E7E2D8] p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={doc.image || "/dr_sheriyaar.webp"}
                    alt={doc.name}
                    className="size-16 rounded-2xl object-cover border border-[#E7E2D8] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-black text-[#111111] truncate">{doc.name}</h2>
                      {doc.isLead && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1]">
                          Lead
                        </span>
                      )}
                      {onLeave ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <EventBusyOutlined sx={{ fontSize: 12 }} /> On Leave
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircleOutlineOutlined sx={{ fontSize: 12 }} /> Available
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#525252] mt-0.5">{doc.role}</p>
                    <p className="text-[11px] text-[#666666] flex items-center gap-1 mt-1">
                      <BadgeOutlined sx={{ fontSize: 13 }} className="text-[#8A5E00]" />
                      <span>{doc.qualifications}</span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs bg-[#FAFAF9] rounded-xl p-3 border border-[#F0ECE3]">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#737373] flex items-center gap-1">
                      <AccessTimeOutlined sx={{ fontSize: 12 }} /> Shift
                    </span>
                    <span className="font-bold text-[#262626] block mt-0.5">
                      {doc.workStart && doc.workEnd ? `${doc.workStart} – ${doc.workEnd}` : doc.schedule}
                    </span>
                    {doc.breakStart && doc.breakEnd && (
                      <span className="text-[10px] text-[#666666]">Break {doc.breakStart}–{doc.breakEnd}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-[#737373] flex items-center gap-1">
                      <ChairOutlined sx={{ fontSize: 12 }} /> Operatory & Load
                    </span>
                    <span className="font-bold text-[#262626] block mt-0.5">{doc.operatory}</span>
                    <span className="text-[10px] text-[#8A5E00] font-bold">
                      {todayLoad} visit{todayLoad === 1 ? "" : "s"} today · {doc._count?.appointments ?? 0} total
                    </span>
                  </div>
                  <div className="col-span-2 pt-1 border-t border-[#E7E2D8]/70">
                    <span className="text-[10px] uppercase font-bold text-[#737373] flex items-center gap-1">
                      <MedicalServicesOutlined sx={{ fontSize: 12 }} /> Specialization
                    </span>
                    <span className="font-semibold text-[#404040] block mt-0.5">{doc.specialty}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#525252]">
                    Consultation: Rs. {doc.consultationFee.toLocaleString("en-PK")}
                  </span>
                  <button
                    type="button"
                    disabled={onLeave}
                    onClick={() => {
                      setBookingDoctorId(doc.id);
                      setBookModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    Book with {doc.name.split(" ").slice(0, 2).join(" ")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <UnifiedBookingModal
        open={bookModalOpen}
        doctorId={bookingDoctorId}
        onOpenChange={(next) => {
          setBookModalOpen(next);
          if (!next) loadDoctors();
        }}
      />
    </div>
  );
}
