import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/permissions";
import { loadPatientProfileBundle } from "@/lib/data/patientClinicalData";
import PatientProfileView from "@/components/admin/patients/PatientProfileView";

export default async function DoctorPatientProfilePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const user = await requireRole(["DOCTOR"], { callbackUrl: `/doctor/patients/${id}`, allowDualDoctor: true });
    const bundle = await loadPatientProfileBundle(id, user.activeRole, user.id);
    if (!bundle) return notFound();

    return (
        <PatientProfileView
            patient={bundle.patient}
            availableTreatments={bundle.treatments}
            clinicalBundle={bundle.clinicalBundle}
            baseRoute="/doctor"
        />
    );
}
