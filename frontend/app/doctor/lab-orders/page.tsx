import { requireRole } from "@/lib/auth/permissions";
import { loadLabOrdersBundle } from "@/lib/data/polishData";
import LabOrdersPanel from "@/features/polish/LabOrdersPanel";

export default async function DoctorLabOrdersPage() {
    await requireRole(["DOCTOR"], { callbackUrl: "/doctor/lab-orders", allowDualDoctor: true });
    const bundle = await loadLabOrdersBundle(false);
    return <LabOrdersPanel initialOrders={bundle.orders} patients={bundle.patients} isAdmin={false} />;
}
