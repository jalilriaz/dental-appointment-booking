import prisma from "@/lib/prisma";
import { listLabOrders } from "@/lib/services/labOrders";
import { listWaitlistEntries } from "@/lib/services/waitlist";
import type { LabOrderRow, WaitlistRow } from "@/features/polish/types";

export async function loadLabOrdersBundle(
    role: "ADMIN" | "STAFF" | "DOCTOR",
    doctorId?: string
) {
    const isAdmin = role === "ADMIN";
    const isDoctor = role === "DOCTOR";

    const [ordersRaw, patients, doctors] = await Promise.all([
        listLabOrders("ALL", isDoctor ? doctorId : undefined),
        prisma.user.findMany({
            where: isDoctor && doctorId
                ? {
                      role: "PATIENT",
                      deletedAt: null,
                      OR: [
                          { primaryDoctorId: doctorId },
                          { appointments: { some: { doctorId } } },
                      ],
                  }
                : { role: "PATIENT", deletedAt: null },
            select: { id: true, name: true, phone: true },
            orderBy: { name: "asc" },
            take: 250,
        }),
        isDoctor
            ? Promise.resolve([])
            : prisma.doctor.findMany({
                  where: { isActive: true },
                  select: { id: true, name: true },
                  orderBy: [{ isLead: "desc" }, { name: "asc" }],
              }),
    ]);

    const orders: LabOrderRow[] = ordersRaw.map((o) => ({
        id: o.id,
        patientId: o.patientId,
        patientName: o.patient?.name || "Patient",
        patientPhone: o.patient?.phone || null,
        doctorId: o.doctorId || null,
        doctorName: o.doctor?.name || null,
        labName: o.labName,
        workType: o.workType,
        toothNumbers: o.toothNumbers,
        shade: o.shade,
        cost: isAdmin ? o.cost : 0,
        status: o.status,
        sentDate: o.sentDate.toISOString(),
        expectedDate: o.expectedDate ? o.expectedDate.toISOString() : null,
        receivedDate: o.receivedDate ? o.receivedDate.toISOString() : null,
        deliveredDate: o.deliveredDate ? o.deliveredDate.toISOString() : null,
        notes: o.notes,
    }));

    return { orders, patients, doctors };
}

export async function loadWaitlistBundle() {
    const [entriesRaw, treatments] = await Promise.all([
        listWaitlistEntries("ALL"),
        prisma.treatment.findMany({
            where: { isActive: true, deletedAt: null },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
        }),
    ]);

    const entries: WaitlistRow[] = entriesRaw.map((e) => ({
        id: e.id,
        patientId: e.patientId,
        patientName: e.patientName,
        patientPhone: e.patientPhone,
        treatmentId: e.treatmentId,
        treatmentName: e.treatment?.name || null,
        preferredDate: e.preferredDate.toISOString(),
        preferredTimeSlot: e.preferredTimeSlot,
        status: e.status,
        notes: e.notes,
        notifiedAt: e.notifiedAt ? e.notifiedAt.toISOString() : null,
    }));

    return { entries, treatments };
}
