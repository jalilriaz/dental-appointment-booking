import { Suspense } from "react";
import prisma from "@/lib/prisma";
import { isDualDoctorAdmin, requireRole } from "@/lib/auth/permissions";
import { formatKarachiDate, getKarachiDayBounds } from "@/lib/format";
import { expirePastAppointments } from "@/lib/appointment-status";
import { AppointmentsSkeleton } from "@/components/LoadingSpinner";
import AppointmentsTable from "@/components/appointments/AppointmentsTable";
import ModeSwitchButton from "@/components/admin/ModeSwitchButton";

export default async function DoctorLandingPage() {
  const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor", allowDualDoctor: true });
  await expirePastAppointments();

  const today = getKarachiDayBounds(0);
  const doctorRecord = await prisma.doctor.findFirst({
    where: { userId: user.id },
    select: { id: true, name: true },
  });

  const appointments = await prisma.appointment.findMany({
    where: {
      startTime: { gte: today.startUtc, lte: today.endUtc },
      ...(doctorRecord ? { doctorId: doctorRecord.id } : {}),
    },
    include: {
      patient: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          patientCode: true,
          gender: true,
          dateOfBirth: true,
          medicalAlerts: true,
        },
      },
      treatment: { select: { id: true, name: true, price: true, durationMin: true } },
      doctor: { select: { id: true, name: true, role: true, operatory: true, isLead: true } },
      patientTreatment: {
        select: {
          id: true,
          totalCost: true,
          totalSessions: true,
          clinicalStatus: true,
          financialStatus: true,
          payments: {
            orderBy: { date: "asc" },
            select: { id: true, amount: true, method: true, date: true, notes: true },
          },
        },
      },
      clinicalNotes: { orderBy: { createdAt: "desc" } },
    },
    orderBy: { startTime: "asc" },
  });

  const serialized = appointments.map((a) => ({
    ...a,
    startTime: a.startTime.toISOString(),
    endTime: a.endTime.toISOString(),
    createdAt: a.createdAt.toISOString(),
    amountPaid: a.amountPaid ?? 0,
    discount: a.discount ?? undefined,
    bookedBy: a.bookedBy ?? undefined,
    patientTreatment: a.patientTreatment
      ? {
          ...a.patientTreatment,
          payments: (a.patientTreatment.payments || []).map((p) => ({
            ...p,
            date: p.date.toISOString(),
          })),
        }
      : undefined,
    clinicalNotes: a.clinicalNotes.map((n) => ({
      ...n,
      odontogramData: n.odontogramData ?? undefined,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    })),
  }));

  const canSwitch = isDualDoctorAdmin(user);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200 mb-1.5">
            Doctor Workspace
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Today&apos;s Appointments
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
            {formatKarachiDate(new Date(), "long")} · {doctorRecord?.name || user.name}
          </p>
        </div>
        {canSwitch && (
          <ModeSwitchButton isDualDoctorAdmin isAdminElevated={false} inAdminWorkspace={false} />
        )}
      </div>

      <Suspense fallback={<AppointmentsSkeleton />}>
        <AppointmentsTable appointments={serialized} userRole={user.activeRole} />
      </Suspense>
    </div>
  );
}
