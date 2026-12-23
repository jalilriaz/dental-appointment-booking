import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/permissions";
import { loadLabOrdersBundle } from "@/lib/data/polishData";
import LabOrdersPanel from "@/features/polish/LabOrdersPanel";

export const dynamic = "force-dynamic";

export default async function DoctorLabOrdersPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/lab-orders" });
    if (!user.doctorId) redirect("/login");

    const bundle = await loadLabOrdersBundle("DOCTOR", user.doctorId);
    return (
        <LabOrdersPanel
            initialOrders={bundle.orders}
            patients={bundle.patients}
            role="DOCTOR"
        />
    );
}
