import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/permissions";
import { isFeatureEnabled } from "@/lib/features";
import { loadWaitlistBundle } from "@/lib/data/polishData";
import WaitlistPanel from "@/features/polish/WaitlistPanel";

export default async function AdminWaitlistPage() {
    if (!(await isFeatureEnabled("waitlist"))) notFound();
    await requireRole(["ADMIN"], { callbackUrl: "/admin/waitlist" });
    const bundle = await loadWaitlistBundle();
    return <WaitlistPanel initialEntries={bundle.entries} treatments={bundle.treatments} />;
}
