import { requireRole } from "@/lib/auth/permissions";
import { loadLabOrdersBundle } from "@/lib/data/polishData";
import LabOrdersPanel from "@/features/polish/LabOrdersPanel";

export const dynamic = "force-dynamic";

export default async function StaffLabOrdersPage() {
    await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/lab-orders" });
    const bundle = await loadLabOrdersBundle("STAFF");
    return (
        <LabOrdersPanel
            initialOrders={bundle.orders}
            patients={bundle.patients}
            doctors={bundle.doctors}
            role="STAFF"
        />
    );
}
