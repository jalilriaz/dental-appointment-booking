import { isDualDoctorAdmin, requireRole } from "@/lib/auth/permissions";
import DoctorShell from "@/components/doctor/DoctorShell";

export default async function DoctorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor", allowDualDoctor: true });

  return (
    <DoctorShell canSwitchToAdmin={isDualDoctorAdmin(user)}>
      {children}
    </DoctorShell>
  );
}
