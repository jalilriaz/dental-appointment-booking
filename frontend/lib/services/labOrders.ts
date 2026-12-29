import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import type { LabOrderStatus, Prisma } from "@/src/generated/client";

export const UNASSIGNED_LAB_LABEL = "To be assigned by desk";

export async function listLabOrders(statusFilter?: string, doctorId?: string) {
    const where: Prisma.LabOrderWhereInput = {};
    if (statusFilter && statusFilter !== "ALL") {
        where.status = statusFilter as LabOrderStatus;
    }
    if (doctorId) {
        where.OR = [
            { doctorId },
            {
                doctorId: null,
                patient: {
                    OR: [
                        { primaryDoctorId: doctorId },
                        { appointments: { some: { doctorId } } },
                    ],
                },
            },
        ];
    }

    return prisma.labOrder.findMany({
        where,
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
            appointment: {
                select: {
                    id: true,
                    startTime: true,
                    treatment: { select: { name: true } },
                },
            },
        },
        orderBy: [{ status: "asc" }, { expectedDate: "asc" }, { createdAt: "desc" }],
        take: 200,
    });
}

export async function createLabOrder(
    input: {
        patientId: string;
        doctorId?: string | null;
        appointmentId?: string | null;
        labName: string;
        workType: string;
        toothNumbers?: string | null;
        shade?: string | null;
        cost: number;
        status?: LabOrderStatus;
        sentDate?: string | null;
        expectedDate?: string | null;
        notes?: string | null;
    },
    actorUserId: string
) {
    const cleanLabName = input.labName.trim() || UNASSIGNED_LAB_LABEL;
    const order = await prisma.labOrder.create({
        data: {
            patientId: input.patientId,
            doctorId: input.doctorId || null,
            appointmentId: input.appointmentId || null,
            labName: cleanLabName,
            workType: input.workType.trim(),
            toothNumbers: input.toothNumbers?.trim() || null,
            shade: input.shade?.trim() || null,
            cost: input.cost,
            status: input.status || "SENT",
            ...(input.sentDate ? { sentDate: new Date(`${input.sentDate}T12:00:00+05:00`) } : {}),
            expectedDate: input.expectedDate ? new Date(`${input.expectedDate}T12:00:00+05:00`) : null,
            notes: input.notes?.trim() || null,
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
            appointment: {
                select: {
                    id: true,
                    startTime: true,
                    treatment: { select: { name: true } },
                },
            },
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        action: "CREATE_LAB_ORDER",
        entity: "LabOrder",
        entityId: order.id,
        details: {
            labName: order.labName,
            workType: order.workType,
            status: order.status,
            doctorId: order.doctorId,
            cost: order.cost,
        },
    });
    return order;
}

export async function updateLabOrder(
    id: string,
    input: {
        status?: LabOrderStatus;
        labName?: string;
        workType?: string;
        toothNumbers?: string | null;
        shade?: string | null;
        cost?: number;
        sentDate?: string | null;
        expectedDate?: string | null;
        notes?: string | null;
    },
    actorUserId: string
) {
    const now = new Date();
    const order = await prisma.labOrder.update({
        where: { id },
        data: {
            ...(input.status ? { status: input.status } : {}),
            ...(input.sentDate
                ? { sentDate: new Date(`${input.sentDate}T12:00:00+05:00`) }
                : input.status === "SENT"
                  ? { sentDate: now }
                  : {}),
            ...(input.status === "RECEIVED" ? { receivedDate: now } : {}),
            ...(input.status === "DELIVERED" ? { deliveredDate: now } : {}),
            ...(input.labName !== undefined ? { labName: input.labName.trim() } : {}),
            ...(input.workType !== undefined ? { workType: input.workType.trim() } : {}),
            ...(input.toothNumbers !== undefined ? { toothNumbers: input.toothNumbers?.trim() || null } : {}),
            ...(input.shade !== undefined ? { shade: input.shade?.trim() || null } : {}),
            ...(input.cost !== undefined ? { cost: input.cost } : {}),
            ...(input.expectedDate !== undefined
                ? { expectedDate: input.expectedDate ? new Date(`${input.expectedDate}T12:00:00+05:00`) : null }
                : {}),
            ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            doctor: { select: { id: true, name: true } },
            appointment: {
                select: {
                    id: true,
                    startTime: true,
                    treatment: { select: { name: true } },
                },
            },
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        action: "UPDATE_LAB_ORDER",
        entity: "LabOrder",
        entityId: id,
        details: { status: order.status, labName: order.labName, cost: order.cost },
    });
    return order;
}

export async function deleteLabOrder(id: string, actorUserId: string) {
    await prisma.labOrder.delete({ where: { id } });
    await logFrontendAudit({
        userId: actorUserId,
        action: "DELETE_LAB_ORDER",
        entity: "LabOrder",
        entityId: id,
    });
}
