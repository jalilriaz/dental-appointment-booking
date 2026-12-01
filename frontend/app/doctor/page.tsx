import { requireRole } from "@/lib/auth/permissions";
import { expirePastAppointments } from "@/lib/appointment-status";
import { loadDoctorDashboardData } from "@/lib/data/doctorDashboard";
import DoctorTodayQueue from "@/components/doctor/DoctorTodayQueue";

export default async function DoctorLandingPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor", allowDualDoctor: true });
    await expirePastAppointments();
    const data = await loadDoctorDashboardData(user.id);

    return (
        <DoctorTodayQueue
            doctorName={data.doctor?.name || user.name}
            counts={data.counts}
            nextPatient={data.nextPatient}
            queue={data.queue}
        />
    );
}
