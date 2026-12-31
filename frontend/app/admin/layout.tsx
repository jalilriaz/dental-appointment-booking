"use client";

import PortalShell, { PortalNavSection } from "@/components/shared/PortalShell";
import {
  DashboardOutlined,
  PersonAddAlt1Outlined,
  CalendarMonthOutlined,
  MedicalServicesOutlined,
  PeopleAltOutlined,
  AttachMoneyOutlined,
  SettingsOutlined,
  BadgeOutlined,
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

const adminNavSections: PortalNavSection[] = [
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

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell
      navSections={adminNavSections}
      portalLabel="Clinical Suite"
      headerLabel="Admin"
      homeHref="/admin"
      maxWidthClass="max-w-[1600px] mx-auto"
    >
      {children}
    </PortalShell>
  );
}
