"use client";

import PortalShell, { PortalNavSection } from "@/components/shared/PortalShell";
import {
  DashboardOutlined,
  CalendarMonthOutlined,
  PersonAddAlt1Outlined,
  PeopleAltOutlined,
  LocalHospitalOutlined,
  PointOfSaleOutlined,
  HourglassTopOutlined,
  BiotechOutlined,
  AccountBalanceWalletOutlined,
} from "@mui/icons-material";

const staffNavSections: PortalNavSection[] = [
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

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell
      navSections={staffNavSections}
      portalLabel="Reception Desk"
      headerLabel="Reception"
      homeHref="/staff"
      maxWidthClass=""
    >
      {children}
    </PortalShell>
  );
}
