"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchApi } from "@/lib/api-client";
import { performLogout } from "@/lib/logout";
import UserProfileMenu from "@/components/admin/header/UserProfileMenu";
import { setPendingAppointmentSearch } from "@/lib/search-handoff";
import {
  MenuOutlined,
  CalendarTodayOutlined,
  OpenInNewOutlined,
  Circle,
  SearchOutlined,
  NotificationsNoneOutlined,
  NotificationsActiveOutlined,
  KeyboardArrowDownOutlined,
  LogoutOutlined,
  LockResetOutlined,
  CheckCircleOutlineOutlined,
  CloseOutlined,
  VerifiedUserOutlined,
  PersonOutlineOutlined,
  AutorenewOutlined,
} from "@mui/icons-material";

interface GlobalSearchPatient {
  id: string;
  name: string;
  phone: string | null;
  patientCode?: number | null;
}

interface GlobalSearchAppointment {
  id: string;
  startTime: string;
  status: string;
  guestName?: string | null;
  guestPhone?: string | null;
  patient?: {
    id: string;
    name: string;
    phone: string | null;
    patientCode?: number | null;
  } | null;
  treatment: { name: string };
}

interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  role: string;
}

interface HeaderNotification {
  id: string;
  title: string;
  description: string;
  meta: string;
  status: string;
  createdAt: string;
  searchTerm: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface HeaderProps {
  onMenuClick: () => void;
  label?: string;
}

export default function Header({
  onMenuClick,
  label = "Admin",
}: HeaderProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [visible, setVisible] = useState(true);
  const [currentDateStr, setCurrentDateStr] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchingDb, setSearchingDb] = useState(false);
  const [searchResults, setSearchResults] = useState<{
    patients: GlobalSearchPatient[];
    appointments: GlobalSearchAppointment[];
  }>({ patients: [], appointments: [] });
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const lastScrollY = useRef(0);

  const searchRef = useRef<HTMLFormElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const [notifPollingBlocked, setNotifPollingBlocked] = useState(false);

  const { data: currentUser } = useQuery<AuthUser | null>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetchApi("/api/auth/me");
      if (!res.ok) return null;
      const data = await res.json();
      return data?.user ?? null;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const { data: notifications = [] } = useQuery<HeaderNotification[]>({
    queryKey: ["header-notifications"],
    enabled:
      !notifPollingBlocked &&
      Boolean(currentUser && (currentUser.role === "ADMIN" || currentUser.role === "STAFF")),
    queryFn: async () => {
      const res = await fetchApi("/api/notifications");
      if (res.status === 401 || res.status === 403) {
        setNotifPollingBlocked(true);
        if (res.status === 401) {
          queryClient.setQueryData(["auth-me"], null);
        }
        return [];
      }
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data?.notifications) ? data.notifications : [];
    },
    refetchInterval: notifPollingBlocked ? false : 30000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const { data: clinicProfile } = useQuery<{
    settings?: { clinicName?: string; clinicAddress?: string };
    doctor?: { name?: string; role?: string; image?: string | null };
  } | null>({
    queryKey: ["clinic-public-profile"],
    queryFn: async () => {
      const res = await fetchApi("/api/settings/public");
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    const onDoctorUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ["clinic-public-profile"] });
    };
    window.addEventListener("doctor-profile-updated", onDoctorUpdated);
    return () => window.removeEventListener("doctor-profile-updated", onDoctorUpdated);
  }, [queryClient]);

  const isDoctorMode = label === "Doctor" || currentUser?.role === "DOCTOR";
  const isStaffMode = !isDoctorMode && (label === "Reception" || currentUser?.role === "STAFF");

  const adminName = isDoctorMode
    ? currentUser?.name || "Doctor"
    : clinicProfile?.doctor?.name || currentUser?.name || "Attending Dentist";
  const adminRole = isDoctorMode
    ? currentUser?.email || "Doctor Portal"
    : clinicProfile?.doctor?.role || "Clinic Director";
  const adminImage = isDoctorMode ? null : clinicProfile?.doctor?.image || null;
  const roleBadgeLabel = isDoctorMode ? "Doctor" : "Admin";
  const accessBadgeLabel = isDoctorMode ? "Doctor Access" : "Administrator Access";
  const staffName = currentUser?.name || "Reception Staff";
  const staffRoleLabel =
    currentUser?.role === "ADMIN" ? "Admin · Reception Desk" : "Staff · Reception Desk";
  const staffSubtitle = currentUser?.email || "On Duty · G-8 Markaz";

  useEffect(() => {
    const now = new Date();
    setCurrentDateStr(
      now.toLocaleDateString("en-US", {
        timeZone: "Asia/Karachi",
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    );

    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY > lastScrollY.current && currentY > 60) {
        setVisible(false);
      } else {
        setVisible(true);
      }
      lastScrollY.current = currentY;
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults({ patients: [], appointments: [] });
      setSearchOpen(false);
      setSearchingDb(false);
      return;
    }

    let active = true;
    setSearchingDb(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchApi(`/api/appointments/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok && active) {
          const data = await res.json();
          setSearchResults({
            patients: data.patients || [],
            appointments: data.appointments || [],
          });
          setSearchOpen(true);
        }
      } catch {
        // Ignore transient network errors
      } finally {
        if (active) setSearchingDb(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const appointmentsBasePath = isDoctorMode ? "/doctor/calendar" : isStaffMode ? "/staff/appointments" : "/admin/appointments";
  const patientsBasePath = isDoctorMode ? "/doctor/patients" : isStaffMode ? "/staff/patients" : "/admin/patients";

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    // The doctor calendar has no text filter, so the results list is the search
    if (isDoctorMode) return;
    setSearchOpen(false);
    setPendingAppointmentSearch(trimmed);
    router.push(appointmentsBasePath);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await performLogout(queryClient, "/login");
  };

  return (
    <header
      className={`sticky top-0 z-30 border-b border-[#EADBC1] bg-white/95 backdrop-blur-md transition-all duration-300 ${
        visible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"
      }`}
    >
      <div className="flex items-center justify-between h-16 px-3 sm:px-6 lg:px-8 gap-2 sm:gap-4 lg:gap-6">
        {/* Left: Mobile Menu Trigger + Global Search */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-xl">
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Toggle navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-[#FFFDF2] text-[#111111] border border-transparent hover:border-[#EADBC1] transition-colors cursor-pointer shrink-0"
          >
            <MenuOutlined sx={{ fontSize: 22 }} />
          </button>

          {/* Global Search Input (Backend DB Search) */}
          <form ref={searchRef} onSubmit={handleSearchSubmit} className="relative w-full">
            <div className="relative flex items-center">
              {searchingDb ? (
                <AutorenewOutlined
                  sx={{ fontSize: 18 }}
                  className="absolute left-3.5 text-[#9A6B00] animate-spin pointer-events-none"
                />
              ) : (
                <SearchOutlined
                  sx={{ fontSize: 18 }}
                  className="absolute left-3.5 text-neutral-400 pointer-events-none"
                />
              )}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchQuery.trim().length >= 2) setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearchOpen(false);
                }}
                aria-label="Search patients, appointments, treatments"
                placeholder="Search patients, appointments, MRN..."
                className="w-full pl-10 pr-10 sm:pr-16 py-2 text-xs sm:text-sm bg-[#FAFAF9] hover:bg-[#FFFDF2] focus:bg-white border border-[#E7E2D8] focus:border-[#CA8A04] rounded-xl text-[#111111] placeholder-neutral-400 transition-all outline-hidden shadow-2xs font-medium"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSearchResults({ patients: [], appointments: [] });
                    setSearchOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 p-1 rounded-md text-[#737373] hover:text-[#525252] transition-colors cursor-pointer"
                >
                  <CloseOutlined sx={{ fontSize: 14 }} />
                </button>
              ) : (
                <div className="absolute right-3 hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#E7E2D8]/60 text-[10px] font-bold text-[#666666] border border-[#D6D0C4]/50">
                  <span>Enter</span>
                </div>
              )}
            </div>

            {searchOpen && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border border-[#E7E2D8] shadow-xl py-2 z-50 max-h-96 overflow-y-auto">
                {searchResults.patients.length === 0 && searchResults.appointments.length === 0 ? (
                  <div className="px-4 py-4 text-center text-xs text-[#666666] font-medium">
                    {searchingDb ? "Searching database..." : `No records found for "${searchQuery.trim()}"`}
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0ECE3]">
                    {searchResults.patients.length > 0 && (
                      <div className="py-1">
                        <p className="px-4 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#737373]">
                          Patients
                        </p>
                        {searchResults.patients.map((p) => (
                          <Link
                            key={p.id}
                            href={`${patientsBasePath}/${p.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-[#FFFDF2] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="size-7 rounded-lg bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] flex items-center justify-center shrink-0">
                                <PersonOutlineOutlined sx={{ fontSize: 15 }} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#111111] truncate">
                                  {p.name}
                                  {p.patientCode ? (
                                    <span className="ml-1.5 text-[10px] font-mono text-neutral-500">
                                      #{p.patientCode}
                                    </span>
                                  ) : null}
                                </p>
                                <p className="text-[11px] text-neutral-500 truncate">
                                  {isDoctorMode ? "Your patient" : p.phone || "No phone"}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold text-[#8A5E00] shrink-0">
                              Profile →
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}

                    {searchResults.appointments.length > 0 && (
                      <div className="py-1">
                        <p className="px-4 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#737373]">
                          Appointments
                        </p>
                        {searchResults.appointments.map((apt) => {
                          const patientName = apt.patient?.name || apt.guestName || "Patient";
                          const dateStr = new Date(apt.startTime).toLocaleDateString("en-US", {
                            timeZone: "Asia/Karachi",
                            month: "short",
                            day: "numeric",
                          });
                          const filterTerm =
                            apt.patient?.name || apt.guestName || apt.patient?.phone || searchQuery.trim();
                          return (
                            <button
                              key={apt.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                if (isDoctorMode) {
                                  router.push(apt.patient?.id ? `${patientsBasePath}/${apt.patient.id}` : appointmentsBasePath);
                                  return;
                                }
                                setPendingAppointmentSearch(filterTerm);
                                router.push(appointmentsBasePath);
                              }}
                              className="w-full text-left flex items-center justify-between gap-3 px-4 py-2 hover:bg-[#FFFDF2] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="size-7 rounded-lg bg-neutral-100 text-neutral-700 border border-neutral-200 flex items-center justify-center shrink-0">
                                  <CalendarTodayOutlined sx={{ fontSize: 14 }} />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#111111] truncate">
                                    {patientName} · {apt.treatment.name}
                                  </p>
                                  <p className="text-[11px] text-neutral-500 truncate">
                                    {dateStr} · {apt.status}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[10px] font-bold text-[#8A5E00] shrink-0">
                                View →
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {!isDoctorMode && (
                      <button
                        type="submit"
                        className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#8A5E00] hover:bg-[#FFFDF2] transition-colors cursor-pointer"
                      >
                        View all matching appointments for &quot;{searchQuery.trim()}&quot; →
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </form>
        </div>

        {/* Right: Status context + Notification bell + Profile menu */}
        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          {/* Shift status badge (hidden on small mobile) */}
          <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFFDF2] border border-[#EADBC1] text-xs text-neutral-700">
            <CalendarTodayOutlined sx={{ fontSize: 14, color: "#9A6B00" }} />
            <span className="font-semibold text-[#111111]">{currentDateStr || "Today"}</span>
            <span className="text-neutral-300">·</span>
            <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
              <Circle sx={{ fontSize: 8, color: "#10b981" }} className="animate-pulse" />
              <span>Shift active (12 PM – 8 PM)</span>
            </div>
          </div>

          {/* Public site link */}
          <Link
            href="/site"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-neutral-700 hover:text-[#8A5E00] hover:bg-[#FFFDF2] border border-[#E7E2D8] hover:border-[#EADBC1] transition-all cursor-pointer"
            title="Open patient-facing website"
          >
            <OpenInNewOutlined sx={{ fontSize: 14 }} />
            <span>Public site</span>
          </Link>

          {/* Notification Bell (Admin & Reception only) */}
          {!isDoctorMode && (
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen(!notifOpen)}
              aria-label="View notifications"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-neutral-700 hover:text-[#8A5E00] hover:bg-[#FFFDF2] border border-[#E7E2D8] hover:border-[#EADBC1] transition-all cursor-pointer"
            >
              <NotificationsNoneOutlined sx={{ fontSize: 20 }} />
              {notifications.length > 0 && (
                <span className="absolute top-2 right-2 size-2 rounded-full bg-[#CA8A04] ring-2 ring-white" />
              )}
            </button>

            {/* Notification Dropdown */}
            {notifOpen && (
              <div className="fixed inset-x-3 top-16 mt-2 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-88 rounded-2xl bg-white border border-[#EADBC1] shadow-xl py-3 z-50 text-left animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between px-4 pb-2 border-b border-neutral-100">
                  <div className="flex items-center gap-2">
                    <NotificationsActiveOutlined sx={{ fontSize: 18, color: "#9A6B00" }} />
                    <span className="text-xs font-bold text-[#111111]">Notifications</span>
                  </div>
                  <span className="text-[10px] font-bold text-[#8A5E00] bg-[#FFFDF2] px-2 py-0.5 rounded-full border border-[#EADBC1]">
                    {notifications.length > 0 ? `${notifications.length} Live` : "0 New"}
                  </span>
                </div>
                <div className="divide-y divide-[#F0ECE3] max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#666666] font-medium">
                      No recent clinical activity today.
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          if (item.searchTerm) {
                            setPendingAppointmentSearch(item.searchTerm);
                          }
                          router.push(appointmentsBasePath);
                        }}
                        className="w-full text-left block px-4 py-3 hover:bg-[#FAFAF9] transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[#262626]">{item.title}</p>
                        <p className="text-[11px] text-[#666666] mt-0.5">{item.description}</p>
                        <span className="text-[10px] text-[#737373] mt-1 block">{item.meta}</span>
                      </button>
                    ))
                  )}
                </div>
                <div className="px-4 pt-2 border-t border-neutral-100">
                  <Link
                    href={appointmentsBasePath}
                    onClick={() => setNotifOpen(false)}
                    className="block text-center text-xs font-bold text-[#8A5E00] hover:text-[#111111] py-1 rounded-lg hover:bg-[#FFFDF2] transition-colors"
                  >
                    View all appointments
                  </Link>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Profile Menu Dropdown */}
          <UserProfileMenu
            profileRef={profileRef}
            profileOpen={profileOpen}
            setProfileOpen={setProfileOpen}
            isStaffMode={isStaffMode}
            staffName={staffName}
            staffRoleLabel={staffRoleLabel}
            staffSubtitle={staffSubtitle}
            adminName={adminName}
            adminRole={adminRole}
            adminImage={adminImage}
            roleBadgeLabel={roleBadgeLabel}
            accessBadgeLabel={accessBadgeLabel}
            loggingOut={loggingOut}
            onLogout={handleLogout}
          />
        </div>
      </div>
    </header>
  );
}
