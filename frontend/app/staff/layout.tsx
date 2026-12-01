import StaffLayoutClient from "@/components/staff/StaffLayoutClient";
import { isFeatureEnabled } from "@/lib/features";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
    const waitlistEnabled = await isFeatureEnabled("waitlist");
    return <StaffLayoutClient waitlistEnabled={waitlistEnabled}>{children}</StaffLayoutClient>;
}
