import prisma from "@/lib/prisma"
import { requireRole } from "@/lib/auth/permissions"
import { Suspense } from "react"
import AppointmentsTable from "@/components/appointments/AppointmentsTable"
import { AppointmentsSkeleton } from "@/components/LoadingSpinner"
import Link from "next/link"
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined"

import { startOfDay, endOfDay } from "date-fns"
import { expirePastAppointments } from "@/lib/appointment-status"
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync"

export const dynamic = "force-dynamic"

export default async function AdminAppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; filter?: string; doctorId?: string }>
}) {
  await requireRole(["ADMIN"], { callbackUrl: "/admin/appointments" })

  // Auto catch-up: expire any past unattended appointments before rendering table
  await expirePastAppointments()

  const { status, filter, doctorId } = await searchParams
  const where: any = {}
  if (doctorId) {
    where.doctorId = doctorId
  }

  if (status) {
    where.status = status
    if (status === "SCHEDULED") {
      where.startTime = {
        gte: startOfDay(new Date()),
      }
    }
  }

  if (filter === "today") {
    const today = new Date()
    where.startTime = {
      gte: startOfDay(today),
      lte: endOfDay(today),
    }
  }

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      patient: { select: { id: true, name: true, email: true, phone: true, patientCode: true, gender: true, dateOfBirth: true, medicalAlerts: true } },
      treatment: {
        select: { id: true, name: true, price: true, durationMin: true, isMultiSession: true, defaultSessions: true },
      },
      doctor: {
        select: { id: true, name: true, role: true, operatory: true, isLead: true },
      },
      patientTreatment: {
        select: {
          id: true,
          totalCost: true,
          totalSessions: true,
          clinicalStatus: true,
          financialStatus: true,
          payments: {
            orderBy: { date: "asc" },
            select: {
              id: true,
              amount: true,
              method: true,
              type: true,
              date: true,
              notes: true,
            },
          },
        },
      },
      clinicalNotes: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { startTime: "asc" },
  })

  // Serialize dates for client component
  const serialized = appointments.map((a) => ({
    ...a,
    startTime: a.startTime.toISOString(),
    endTime: a.endTime.toISOString(),
    createdAt: a.createdAt.toISOString(),
    amountPaid: a.amountPaid ?? 0, // Convert null to 0
    patientTreatment: a.patientTreatment ? {
      ...a.patientTreatment,
      payments: (a.patientTreatment.payments || []).map((p) => ({
        ...p,
        date: p.date.toISOString(),
      })),
    } : null,
    clinicalNotes: a.clinicalNotes.map((n) => ({
      ...n,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    })),
  }))

  return (
    <div className="space-y-6">
      <LiveAppointmentsSync />
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111111] tracking-tight">
            Appointments
          </h1>
          <p className="text-sm text-[#525252] font-medium">
            Manage and track all appointments.
          </p>
        </div>
        <Link
          href="/admin/walk-in"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A0A0A] hover:bg-[#111111] text-[#FFD700] text-sm font-semibold transition-all shadow-xs cursor-pointer mt-3 sm:mt-0 self-start sm:self-auto"
        >
          <EventAvailableOutlinedIcon className="size-4" />
          Book Appointment
        </Link>
      </div>
      <Suspense fallback={<AppointmentsSkeleton />}>
        <AppointmentsTable appointments={serialized} />
      </Suspense>
    </div>
  )
}
