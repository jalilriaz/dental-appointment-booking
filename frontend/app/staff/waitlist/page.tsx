import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/permissions";
import { isFeatureEnabled } from "@/lib/features";
import { loadWaitlistBundle } from "@/lib/data/polishData";
import WaitlistPanel from "@/features/polish/WaitlistPanel";

export default async function StaffWaitlistPage() {
    if (!(await isFeatureEnabled("waitlist"))) notFound();
    await requireRole(["ADMIN", "DOCTOR", "STAFF"], { callbackUrl: "/staff/waitlist" });
    const bundle = await loadWaitlistBundle();
    return <WaitlistPanel initialEntries={bundle.entries} treatments={bundle.treatments} />;
}
