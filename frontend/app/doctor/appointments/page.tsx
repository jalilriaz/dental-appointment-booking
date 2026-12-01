import { Suspense } from "react";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { AppointmentsSkeleton } from "@/components/LoadingSpinner";
import AppointmentsTable from "@/components/appointments/AppointmentsTable";

export default async function DoctorAppointmentsPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/appointments", allowDualDoctor: true });
    const doctorRecord =
        (await prisma.doctor.findFirst({ where: { userId: user.id }, select: { id: true } })) ||
        (await prisma.doctor.findFirst({ where: { isLead: true, isActive: true }, select: { id: true } }));

    const appointments = await prisma.appointment.findMany({
        where: doctorRecord ? { doctorId: doctorRecord.id } : { id: "__none__" },
        include: {
            patient: { select: { id: true, name: true, email: true, phone: true, patientCode: true, medicalAlerts: true } },
            treatment: { select: { id: true, name: true, price: true, durationMin: true } },
            doctor: { select: { id: true, name: true, role: true, operatory: true, isLead: true } },
            clinicalNotes: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { startTime: "desc" },
        take: 250,
    });

    const serialized = appointments.map((a) => ({
        id: a.id,
        startTime: a.startTime.toISOString(),
        endTime: a.endTime.toISOString(),
        status: a.status,
        notes: a.notes,
        followUpInstruction: a.followUpInstruction ?? undefined,
        bookedBy: a.bookedBy ?? undefined,
        createdAt: a.createdAt.toISOString(),
        patient: a.patient,
        treatment: a.treatment,
        doctor: a.doctor,
        clinicalNotes: a.clinicalNotes.map((n) => ({
            ...n,
            odontogramData: n.odontogramData ?? undefined,
            createdAt: n.createdAt.toISOString(),
            updatedAt: n.updatedAt.toISOString(),
        })),
    }));

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">My Appointments</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Day and week schedule, filters, clinical notes, and follow-up instructions.</p>
            </div>
            <Suspense fallback={<AppointmentsSkeleton />}>
                <AppointmentsTable appointments={serialized as any} userRole="DOCTOR" />
            </Suspense>
        </div>
    );
}
