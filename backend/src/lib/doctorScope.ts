import prisma from './prisma';

export async function doctorCanAccessPatient(doctorId: string, patientId: string): Promise<boolean> {
    const patient = await prisma.user.findFirst({
        where: {
            id: patientId,
            role: 'PATIENT',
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
