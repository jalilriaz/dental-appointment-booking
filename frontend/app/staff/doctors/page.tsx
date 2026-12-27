import { requireRole } from "@/lib/auth/permissions";
import StaffDoctorsClient from "./StaffDoctorsClient";

export const dynamic = "force-dynamic";

export default async function StaffDoctorsPage() {
    await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/doctors" });
    return <StaffDoctorsClient />;
}
