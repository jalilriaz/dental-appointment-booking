"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import CalendarMonthOutlined from "@mui/icons-material/CalendarMonthOutlined";
import PeopleAltOutlined from "@mui/icons-material/PeopleAltOutlined";
import BiotechOutlined from "@mui/icons-material/BiotechOutlined";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import TodayOutlined from "@mui/icons-material/TodayOutlined";
import AdminPanelSettingsOutlined from "@mui/icons-material/AdminPanelSettingsOutlined";
import CloseOutlined from "@mui/icons-material/CloseOutlined";
import Header from "@/components/admin/Header";

const DOCTOR_NAV = [
    { label: "Today", href: "/doctor", icon: TodayOutlined },
    { label: "Appointments", href: "/doctor/appointments", icon: CalendarMonthOutlined },
    { label: "Patients", href: "/doctor/patients", icon: PeopleAltOutlined },
    { label: "Lab Orders", href: "/doctor/lab-orders", icon: BiotechOutlined },
    { label: "My Schedule", href: "/doctor/schedule", icon: EventBusyOutlined },
];

export default function DoctorShell({
    children,
    canSwitchToAdmin,
}: {
    children: React.ReactNode;
    canSwitchToAdmin: boolean;
}) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const pathname = usePathname();
    const isActive = (href: string) => (href === "/doctor" ? pathname === "/doctor" : pathname.startsWith(href));

    return (
        <div className="min-h-screen bg-slate-50/80">
            {sidebarOpen && (
                <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
            )}

            <aside className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200/90 flex flex-col text-slate-800 transition-transform duration-300 lg:translate-x-0 shadow-sm ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
                <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100 shrink-0">
                    <Link href="/doctor" className="flex items-center gap-3 group">
                        <div className="relative size-10 rounded-2xl bg-[#0B1528] p-2 flex items-center justify-center shadow-md shadow-teal-700/15">
                            <Image src="/logo.svg" alt="Elite Dental Logo" width={28} height={28} className="w-full h-full object-contain" priority />
                        </div>
                        <div>
                            <span className="font-black text-sm text-slate-900 tracking-tight font-sans block leading-none">
                                ELITE <span className="text-teal-600">DENTAL</span>
                            </span>
                            <p className="text-[10px] text-teal-700 font-extrabold tracking-wider uppercase mt-1">Doctor Portal</p>
                        </div>
                    </Link>
                    <button type="button" onClick={() => setSidebarOpen(false)} aria-label="Close menu" className="lg:hidden p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer">
                        <CloseOutlined sx={{ fontSize: 20 }} />
                    </button>
                </div>

                <nav className="flex-1 py-4 px-3 space-y-4 overflow-y-auto">
                    <div className="space-y-1">
                        <p className="px-3 pb-1 text-[10px] uppercase tracking-wider text-slate-400 font-extrabold">Doctor Desk</p>
                        {DOCTOR_NAV.map((item) => {
                            const Icon = item.icon;
                            const active = isActive(item.href);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setSidebarOpen(false)}
                                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                                        active
                                            ? "bg-teal-50 text-teal-800 border border-teal-200/80 shadow-2xs font-extrabold"
                                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
                                    }`}
                                >
                                    <Icon sx={{ fontSize: 18, color: active ? "#0d9488" : "#64748b" }} />
                                    <span>{item.label}</span>
                                    {active && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-teal-600" />}
                                </Link>
                            );
                        })}

                        {canSwitchToAdmin && (
                            <div className="pt-3 mt-3 border-t border-slate-100">
                                <Link
                                    href="/admin"
                                    onClick={() => setSidebarOpen(false)}
                                    className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold text-teal-700 hover:bg-teal-50/70 transition-all"
                                >
                                    <AdminPanelSettingsOutlined sx={{ fontSize: 18, color: "#0d9488" }} />
                                    <span>Switch to Admin</span>
                                </Link>
                            </div>
                        )}
                    </div>
                </nav>
            </aside>

            <div className="lg:pl-64 flex flex-col min-h-screen min-w-0">
                <Header onMenuClick={() => setSidebarOpen(true)} label="Doctor" />
                <main className="flex-1 p-4 sm:p-6 lg:p-8 w-full max-w-[1600px] mx-auto min-w-0">{children}</main>
            </div>
        </div>
    );
}
