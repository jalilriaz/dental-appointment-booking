import { requireRole } from "@/lib/auth/permissions";
import prisma from "@/lib/prisma";
import DoctorScheduleCard from "@/components/doctor/DoctorScheduleCard";

export default async function DoctorSchedulePage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/schedule", allowDualDoctor: true });
    const doc =
        (await prisma.doctor.findFirst({ where: { userId: user.id } })) ||
        (await prisma.doctor.findFirst({ where: { isLead: true, isActive: true } }));

    if (!doc) {
        return <p className="text-sm text-slate-500">Doctor profile not linked.</p>;
    }

    const now = new Date();
    const affected =
        doc.unavailableFrom && doc.unavailableTo
            ? await prisma.appointment.findMany({
                  where: {
                      doctorId: doc.id,
                      startTime: { gte: doc.unavailableFrom > now ? doc.unavailableFrom : now, lte: doc.unavailableTo },
                      status: { in: ["SCHEDULED", "RESCHEDULED"] },
                  },
                  select: { id: true, startTime: true, patient: { select: { name: true } }, treatment: { select: { name: true } } },
                  orderBy: { startTime: "asc" },
              })
            : [];

    return (
        <div className="space-y-6 max-w-3xl">
            <div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">My Schedule &amp; Leave</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">Review your clinic hours and block leave dates.</p>
            </div>
            <DoctorScheduleCard
                initial={{
                    doctor: {
                        name: doc.name,
                        workDayStart: doc.workDayStart || "12:00",
                        workDayEnd: doc.workDayEnd || "20:00",
                        weeklyWorkingDays: doc.weeklyWorkingDays || "Monday–Saturday",
                        isActive: doc.isActive,
                        unavailableFrom: doc.unavailableFrom ? doc.unavailableFrom.toISOString().slice(0, 10) : "",
                        unavailableTo: doc.unavailableTo ? doc.unavailableTo.toISOString().slice(0, 10) : "",
                        unavailableReason: doc.unavailableReason || "",
                    },
                    affectedCount: affected.length,
                    affectedAppointments: affected.map((a) => ({ ...a, startTime: a.startTime.toISOString() })),
                }}
            />
        </div>
    );
}
