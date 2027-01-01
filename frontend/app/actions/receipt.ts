"use server";

import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import type { ReceiptSourceAppointment } from "@/lib/receipt";

/** A visit with the payments actually saved, ready for `buildAppointmentReceiptData`. */
export async function getVisitReceiptSource(appointmentId: string): Promise<ReceiptSourceAppointment | null> {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return null;

    const visit = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true, dateOfBirth: true, gender: true } },
            treatment: { select: { name: true, price: true } },
            doctor: { select: { name: true } },
            payments: { orderBy: { date: "desc" }, take: 1, select: { method: true } },
            patientTreatment: {
                select: {
                    totalCost: true,
                    totalSessions: true,
                    payments: { orderBy: { date: "asc" }, select: { date: true, method: true, amount: true, type: true } },
                },
            },
        },
    });
    if (!visit) return null;

    const { payments, startTime, patientTreatment, ...rest } = visit;
    return {
        ...rest,
        startTime: startTime.toISOString(),
        paymentMethod: payments[0]?.method,
        patientTreatment: patientTreatment && {
            ...patientTreatment,
            payments: patientTreatment.payments.map((p) => ({ ...p, date: p.date.toISOString() })),
        },
    };
}
