import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { AppointmentsSkeleton } from "@/components/LoadingSpinner";
import AppointmentsTable from "@/components/appointments/AppointmentsTable";
import { Suspense } from "react";
import Link from "next/link";
import ArrowBackOutlinedIcon from "@mui/icons-material/ArrowBackOutlined";
import StaffBookAppointmentButton from "@/components/staff/StaffBookAppointmentButton";

import { startOfDay, endOfDay } from "date-fns";
import { expirePastAppointments } from "@/lib/appointment-status";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";

export const dynamic = "force-dynamic";

export default async function StaffAppointmentsPage({
    searchParams,
}: {
    searchParams: Promise<{ status?: string; filter?: string; q?: string }>;
}) {
    const session = await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/appointments" });

    // Auto catch-up: expire any past unattended appointments before rendering table
    await expirePastAppointments();

    const { status, filter, q } = await searchParams;
    const where: any = {};

    if (status) {
        where.status = status;
        if (status === "SCHEDULED") {
            where.startTime = {
                gte: startOfDay(new Date()),
            };
        }
    }

    if (filter === "today") {
        const today = new Date();
        where.startTime = {
            gte: startOfDay(today),
            lte: endOfDay(today),
        };
    } else if (filter === "tomorrow") {
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        where.startTime = {
            gte: startOfDay(tomorrow),
            lte: endOfDay(tomorrow),
        };
    }

    const appointments = await prisma.appointment.findMany({
        where,
        include: {
            patient: { select: { id: true, name: true, email: true, phone: true, patientCode: true, medicalAlerts: true } },
            treatment: { select: { id: true, name: true, price: true, durationMin: true, isMultiSession: true, defaultSessions: true } },
            doctor: { select: { id: true, name: true, role: true, operatory: true, isLead: true } },
            patientTreatment: {
                select: {
                    id: true,
                    totalCost: true,
                    totalSessions: true,
                    clinicalStatus: true,
                    financialStatus: true,
                    payments: {
                        select: { id: true, amount: true, method: true, type: true, date: true },
                        orderBy: { date: "asc" },
                    },
                },
            },
            clinicalNotes: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { startTime: "desc" },
        take: 500,
    });

    // Serialize dates for client component
    const serialized = appointments.map((a) => ({
        ...a,
        startTime: a.startTime.toISOString(),
        endTime: a.endTime.toISOString(),
        createdAt: a.createdAt.toISOString(),
        amountPaid: a.amountPaid ?? undefined,
        discount: a.discount ?? undefined,
        bookedBy: a.bookedBy ?? undefined,
        patientTreatment: a.patientTreatment ? {
            ...a.patientTreatment,
            payments: (a.patientTreatment.payments || []).map((p) => ({
                ...p,
                date: p.date.toISOString(),
            })),
        } : undefined,
        clinicalNotes: a.clinicalNotes.map((n) => ({
            ...n,
            odontogramData: n.odontogramData ?? undefined,
            createdAt: n.createdAt.toISOString(),
            updatedAt: n.updatedAt.toISOString(),
        })),
    }));

    return (
        <div className="w-full space-y-6">
            <LiveAppointmentsSync />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <Link href="/staff" className="text-xs text-[#8A5E00] hover:text-[#111111] flex items-center gap-1.5 mb-1.5 font-bold transition-premium">
                        <ArrowBackOutlinedIcon sx={{ fontSize: 14 }} /> Back to Dashboard
                    </Link>
                    <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">All Appointments</h1>
                    <p className="text-xs sm:text-sm text-[#666666] font-medium mt-0.5">Manage schedule, operatory allocations, and view patient details.</p>
                </div>
                <StaffBookAppointmentButton label="Book for Patient" />
            </div>

            <Suspense fallback={<AppointmentsSkeleton />}>
                <AppointmentsTable
                    appointments={serialized}
                    userRole={session.role}
                    initialSearch={q}
                />
            </Suspense>
        </div>
    );
}
