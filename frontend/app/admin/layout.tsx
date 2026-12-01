import AdminLayoutClient from "@/components/admin/AdminLayoutClient";
import { isFeatureEnabled } from "@/lib/features";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    const waitlistEnabled = await isFeatureEnabled("waitlist");
    return <AdminLayoutClient waitlistEnabled={waitlistEnabled}>{children}</AdminLayoutClient>;
}
