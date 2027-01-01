import prisma from "@/lib/prisma";

/** A record linked to a visit must belong to the same patient as that visit. */
export async function assertVisitBelongsTo(patientId: string, appointmentId?: string | null) {
    if (!appointmentId) return;
    const visit = await prisma.appointment.findFirst({ where: { id: appointmentId, patientId }, select: { id: true } });
    if (!visit) throw new Error("That visit belongs to a different patient.");
}
