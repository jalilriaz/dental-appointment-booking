"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  DashboardOutlined,
  CalendarMonthOutlined,
  PersonAddAlt1Outlined,
  PeopleAltOutlined,
  CloseOutlined,
  LocalHospitalOutlined,
  PointOfSaleOutlined,
  HourglassTopOutlined,
  BiotechOutlined,
  AccountBalanceWalletOutlined,
} from "@mui/icons-material";

const navSections = [
  {
    title: "Front Desk Operations",
    items: [
      { label: "Dashboard", href: "/staff", icon: DashboardOutlined },
      { label: "Walk-In Booking", href: "/staff/book", icon: PersonAddAlt1Outlined },
      { label: "Appointments", href: "/staff/appointments", icon: CalendarMonthOutlined },
      { label: "Waitlist", href: "/staff/waitlist", icon: HourglassTopOutlined },
      { label: "Lab Orders", href: "/staff/lab-orders", icon: BiotechOutlined },
      { label: "Patients Directory", href: "/staff/patients", icon: PeopleAltOutlined },
      { label: "Open Balances", href: "/staff/receivables", icon: AccountBalanceWalletOutlined },
      { label: "Doctor on Duty", href: "/staff/doctors", icon: LocalHospitalOutlined },
      { label: "Daily Closing", href: "/staff/closing", icon: PointOfSaleOutlined },
    ],
  },
];

export default function StaffSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/staff") return pathname === "/staff";
    return pathname.startsWith(href);
  }

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-[#E7E2D8] flex flex-col transition-transform duration-300 shadow-sm lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {/* Clinic Brand Identity with Official SVG Logo */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-[#F0ECE3]">
          <Link href="/staff" className="flex items-center gap-3 group">
            <div className="relative size-10 rounded-2xl bg-[#0A0A0A] p-2 flex items-center justify-center shadow-md shadow-black/15 group-hover:scale-105 transition-transform duration-300">
              <Image
                src="/logo.svg"
                alt="Elite Dental Logo"
                width={28}
                height={28}
                className="w-full h-full object-contain"
                priority
              />
            </div>
            <div>
              <span className="text-sm font-black text-[#111111] tracking-tight font-sans block leading-none">
                ELITE <span className="text-[#8A5E00]">DENTAL</span>
              </span>
              <p className="text-[10px] text-[#8A5E00] font-extrabold tracking-wider uppercase mt-1">
                Reception Desk
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="lg:hidden p-1.5 text-[#737373] hover:text-[#262626] hover:bg-[#F5F3EE] rounded-lg transition-colors cursor-pointer"
          >
            <CloseOutlined sx={{ fontSize: 20 }} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              <p className="px-3 text-[10px] uppercase tracking-wider text-[#737373] font-extrabold">
                {section.title}
              </p>
              <div className="space-y-0.5 pt-1">
                {section.items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${active
                        ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] shadow-2xs font-extrabold"
                        : "text-[#525252] hover:bg-[#FAFAF9] hover:text-[#0A0A0A] font-semibold"
                        }`}
                    >
                      <Icon
                        sx={{
                          fontSize: 19,
                          color: active ? "#9A6B00" : "#94a3b8",
                        }}
                      />
                      <span className="truncate">{item.label}</span>
                      {active && (
                        <div className="ml-auto w-1.5 h-1.5 rounded-full bg-[#0A0A0A] shadow-xs" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
