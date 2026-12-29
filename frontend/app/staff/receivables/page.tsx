import { requireRole } from "@/lib/auth/permissions";
import { getAgingReport } from "@/lib/data/agingReport";
import ReceivablesQueue from "@/features/staff/ReceivablesQueue";

export const dynamic = "force-dynamic";

export default async function StaffReceivablesPage() {
    await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/receivables" });
    const aging = await getAgingReport();
    return <ReceivablesQueue initialData={aging} />;
}
