"use client";

import PortalShell, { PortalNavSection } from "@/components/shared/PortalShell";
import {
  DashboardOutlined,
  CalendarMonthOutlined,
  PeopleAltOutlined,
  BiotechOutlined,
  EventBusyOutlined,
} from "@mui/icons-material";

const doctorNavSections: PortalNavSection[] = [
  {
    title: "Clinical Practice",
    items: [
      { label: "Dashboard", href: "/doctor", icon: DashboardOutlined },
      { label: "My Calendar", href: "/doctor/calendar", icon: CalendarMonthOutlined },
      { label: "My Patients", href: "/doctor/patients", icon: PeopleAltOutlined },
      { label: "Lab Orders", href: "/doctor/lab-orders", icon: BiotechOutlined },
      { label: "My Schedule", href: "/doctor/schedule", icon: EventBusyOutlined },
    ],
  },
];

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalShell
      navSections={doctorNavSections}
      portalLabel="Doctor Portal"
      headerLabel="Doctor"
      homeHref="/doctor"
      maxWidthClass="max-w-[1500px] mx-auto"
    >
      {children}
    </PortalShell>
  );
}
