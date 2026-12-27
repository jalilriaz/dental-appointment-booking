import { notFound, redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient } from "@/lib/auth/doctorScope";
import { loadPatientProfileBundle } from "@/lib/data/patientClinicalData";
import PatientProfileView from "@/components/admin/patients/PatientProfileView";

export const dynamic = "force-dynamic";

export default async function DoctorPatientProfilePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const user = await requireRole(["DOCTOR"], { callbackUrl: `/doctor/patients/${id}` });
    if (!user.doctorId) redirect("/login");

    const allowed = await doctorCanAccessPatient(user.doctorId, id);
    if (!allowed) return notFound();

    const [bundle, doctor] = await Promise.all([
        loadPatientProfileBundle(id, "DOCTOR"),
        prisma.doctor.findUnique({ where: { id: user.doctorId }, select: { name: true } }),
    ]);
    if (!bundle) return notFound();

    return (
        <PatientProfileView
            patient={bundle.patient}
            availableTreatments={bundle.treatments}
            clinicalBundle={bundle.clinicalBundle}
            baseRoute="/doctor"
            lockedDoctorId={user.doctorId}
            lockedDoctorName={doctor?.name}
        />
    );
}
