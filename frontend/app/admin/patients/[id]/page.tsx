import { requireRole } from "@/lib/auth/permissions";
import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import PatientProfileView from "@/components/admin/patients/PatientProfileView";
import ReassignDoctorBar from "@/components/admin/patients/ReassignDoctorBar";
import { loadPatientProfileBundle } from "@/lib/data/patientClinicalData";

export default async function AdminPatientProfilePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    await requireRole(["ADMIN"], { callbackUrl: `/admin/patients/${id}` });

    const [bundle, activeDoctors] = await Promise.all([
        loadPatientProfileBundle(id, "ADMIN"),
        prisma.doctor.findMany({
            where: { isActive: true },
            select: { id: true, name: true, specialty: true },
            orderBy: [{ isLead: "desc" }, { name: "asc" }],
        }),
    ]);
    if (!bundle) return notFound();

    return (
        <>
            <ReassignDoctorBar
                patientId={bundle.patient.id}
                currentDoctorId={bundle.patient.primaryDoctorId ?? null}
                doctors={activeDoctors}
            />
            <PatientProfileView
                patient={bundle.patient}
                availableTreatments={bundle.treatments}
                clinicalBundle={bundle.clinicalBundle}
                baseRoute="/admin"
            />
        </>
    );
}
