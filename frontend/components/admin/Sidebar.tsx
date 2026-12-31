"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  DashboardOutlined,
  PersonAddAlt1Outlined,
  CalendarMonthOutlined,
  MedicalServicesOutlined,
  PeopleAltOutlined,
  AttachMoneyOutlined,
  SettingsOutlined,
  BadgeOutlined,
  CloseOutlined,
  ReceiptLongOutlined,
  PointOfSaleOutlined,
  MarkEmailReadOutlined,
  BiotechOutlined,
  HourglassTopOutlined,
  StarOutlineOutlined,
  LocalHospitalOutlined,
  HistoryOutlined,
  Inventory2Outlined,
} from "@mui/icons-material";

const navSections = [
  {
    title: "Clinical Desk",
    items: [
      { label: "Dashboard", href: "/admin", icon: DashboardOutlined },
      { label: "Walk-In Booking", href: "/admin/walk-in", icon: PersonAddAlt1Outlined },
      { label: "Appointments", href: "/admin/appointments", icon: CalendarMonthOutlined },
      { label: "Waitlist", href: "/admin/waitlist", icon: HourglassTopOutlined },
      { label: "Lab Orders", href: "/admin/lab-orders", icon: BiotechOutlined },
      { label: "Patients Directory", href: "/admin/patients", icon: PeopleAltOutlined },
    ],
  },
  {
    title: "Practice & Revenue",
    items: [
      { label: "Services & Pricing", href: "/admin/services", icon: MedicalServicesOutlined },
      { label: "Reports & Profit", href: "/admin/revenue", icon: AttachMoneyOutlined },
      { label: "Expenses", href: "/admin/expenses", icon: ReceiptLongOutlined },
      { label: "Inventory", href: "/admin/inventory", icon: Inventory2Outlined },
      { label: "Daily Closing", href: "/admin/closing", icon: PointOfSaleOutlined },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "Notification Log", href: "/admin/notifications", icon: MarkEmailReadOutlined },
      { label: "Patient Feedback", href: "/admin/feedback", icon: StarOutlineOutlined },
      { label: "Doctors", href: "/admin/doctors", icon: LocalHospitalOutlined },
      { label: "Staff Accounts", href: "/admin/staff", icon: BadgeOutlined },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: HistoryOutlined },
      { label: "Clinic Settings", href: "/admin/settings", icon: SettingsOutlined },
    ],
  },
];

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-[#E7E2D8] flex flex-col text-[#262626] transition-transform duration-300 lg:translate-x-0 shadow-sm ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-[#F0ECE3] shrink-0">
          <Link href="/admin" className="flex items-center gap-3 group">
            <div className="relative size-10 rounded-2xl bg-[#0A0A0A] p-2 flex items-center justify-center shadow-md shadow-black/15 group-hover:scale-105 transition-transform duration-300 shrink-0">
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
              <span className="font-black text-sm text-[#111111] tracking-tight font-sans block leading-none">
                ELITE <span className="text-[#8A5E00]">DENTAL</span>
              </span>
              <p className="text-[10px] text-[#8A5E00] font-extrabold tracking-wider uppercase mt-1">
                Clinical Suite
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

        <nav className="flex-1 py-3 px-3 space-y-4 overflow-y-auto">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-0.5">
              <p className="px-3 pb-1 text-[10px] uppercase tracking-wider text-[#737373] font-extrabold">
                {section.title}
              </p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center gap-3 px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                      active
                        ? "bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] shadow-2xs font-extrabold"
                        : "text-[#525252] hover:bg-[#FAFAF9] hover:text-[#0A0A0A] font-semibold"
                    }`}
                  >
                    <Icon sx={{ fontSize: 18, color: active ? "#9A6B00" : "#94a3b8" }} />
                    <span className="truncate">{item.label}</span>
                    {active && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-[#0A0A0A] shadow-xs" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
