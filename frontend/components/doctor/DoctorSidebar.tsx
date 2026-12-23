"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  DashboardOutlined,
  CalendarMonthOutlined,
  PeopleAltOutlined,
  BiotechOutlined,
  EventBusyOutlined,
  CloseOutlined,
} from "@mui/icons-material";

const navItems = [
  { label: "Dashboard", href: "/doctor", icon: DashboardOutlined },
  { label: "My Calendar", href: "/doctor/calendar", icon: CalendarMonthOutlined },
  { label: "My Patients", href: "/doctor/patients", icon: PeopleAltOutlined },
  { label: "Lab Orders", href: "/doctor/lab-orders", icon: BiotechOutlined },
  { label: "My Schedule", href: "/doctor/schedule", icon: EventBusyOutlined },
];

export default function DoctorSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/doctor" ? pathname === "/doctor" : pathname.startsWith(href));

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden" onClick={onClose} />
      )}
      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200/90 flex flex-col transition-transform duration-300 shadow-sm lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100">
          <Link href="/doctor" className="flex items-center gap-3 group">
            <div className="relative size-10 rounded-2xl bg-[#0B1528] p-2 flex items-center justify-center shadow-md shadow-teal-700/15">
              <Image src="/logo.svg" alt="Elite Dental Logo" width={28} height={28} className="w-full h-full object-contain" priority />
            </div>
            <div>
              <span className="text-sm font-black text-slate-900 tracking-tight block leading-none">
                ELITE <span className="text-teal-600">DENTAL</span>
              </span>
              <p className="text-[10px] text-teal-700 font-extrabold tracking-wider uppercase mt-1">
                Doctor Portal
              </p>
            </div>
          </Link>
          <button type="button" onClick={onClose} aria-label="Close menu" className="lg:hidden p-1.5 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer">
            <CloseOutlined sx={{ fontSize: 20 }} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 pb-1 text-[10px] uppercase tracking-wider text-slate-400 font-extrabold">
            Clinical Practice
          </p>
          {navItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                  active
                    ? "bg-teal-50 text-teal-800 border border-teal-200/80 shadow-2xs font-extrabold"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-950 font-semibold"
                }`}
              >
                <Icon sx={{ fontSize: 19, color: active ? "#0d9488" : "#94a3b8" }} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
