import { requireRole } from "@/lib/auth/permissions";
import { loadLabOrdersBundle } from "@/lib/data/polishData";
import LabOrdersPanel from "@/features/polish/LabOrdersPanel";

export const dynamic = "force-dynamic";

export default async function AdminLabOrdersPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/lab-orders" });
    const bundle = await loadLabOrdersBundle("ADMIN");
    return (
        <LabOrdersPanel
            initialOrders={bundle.orders}
            patients={bundle.patients}
            doctors={bundle.doctors}
            role="ADMIN"
        />
    );
}
