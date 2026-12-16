import prisma from "@/lib/prisma";
import { requireActionRole, type VerifiedSessionUser } from "@/lib/auth/permissions";

export async function requireDoctorContext(): Promise<
    | { ok: true; user: VerifiedSessionUser; doctorId: string }
    | { ok: false; error: string; status: 401 | 403 }
> {
    const auth = await requireActionRole(["DOCTOR"]);
    if (!auth.ok) return auth;

    if (!auth.user.doctorId) {
        return { ok: false, error: "Forbidden: No active doctor profile linked to this account.", status: 403 };
    }

    const doctor = await prisma.doctor.findUnique({
        where: { id: auth.user.doctorId },
        select: { id: true, isActive: true },
    });

    if (!doctor || !doctor.isActive) {
        return { ok: false, error: "Forbidden: Doctor profile is inactive.", status: 403 };
    }

    return { ok: true, user: auth.user, doctorId: doctor.id };
}

export async function doctorCanAccessPatient(doctorId: string, patientId: string): Promise<boolean> {
    const patient = await prisma.user.findFirst({
        where: {
            id: patientId,
            role: "PATIENT",
            deletedAt: null,
            OR: [
                { primaryDoctorId: doctorId },
                { appointments: { some: { doctorId } } },
            ],
        },
        select: { id: true },
    });
    return Boolean(patient);
}

export async function doctorCanAccessAppointment(doctorId: string, appointmentId: string): Promise<boolean> {
    const appt = await prisma.appointment.findFirst({
        where: { id: appointmentId, doctorId },
        select: { id: true },
    });
    return Boolean(appt);
}
