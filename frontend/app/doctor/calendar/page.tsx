import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/admin/shared";
import LiveAppointmentsSync from "@/components/shared/LiveAppointmentsSync";

export const dynamic = "force-dynamic";

export default async function DoctorCalendarPage() {
    const user = await requireRole(["DOCTOR"], { callbackUrl: "/doctor/calendar" });
    if (!user.doctorId) redirect("/login");

    const appointments = await prisma.appointment.findMany({
        where: {
            doctorId: user.doctorId,
            startTime: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
        include: {
            patient: { select: { id: true, name: true, phone: true, patientCode: true } },
            treatment: { select: { name: true, durationMin: true } },
        },
        orderBy: { startTime: "asc" },
        take: 150,
    });

    const grouped = new Map<string, typeof appointments>();
    for (const apt of appointments) {
        const key = apt.startTime.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
        const list = grouped.get(key) || [];
        list.push(apt);
        grouped.set(key, list);
    }

    return (
        <div className="space-y-6">
            <LiveAppointmentsSync />
            <PageHeader
                title="My Calendar"
                subtitle="Your personal appointment schedule (last 7 days & upcoming)."
            />

            {grouped.size === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                    No appointments found on your calendar.
                </div>
            ) : (
                <div className="space-y-4">
                    {Array.from(grouped.entries()).map(([dateKey, items]) => (
                        <div key={dateKey} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 text-xs font-extrabold text-slate-800">
                                {new Date(`${dateKey}T12:00:00+05:00`).toLocaleDateString("en-US", {
                                    weekday: "long",
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                })}
                            </div>
                            <div className="divide-y divide-slate-100">
                                {items.map((apt) => (
                                    <div key={apt.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                                        <div>
                                            <span className="font-bold text-slate-900">
                                                {apt.startTime.toLocaleTimeString("en-US", {
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                    timeZone: "Asia/Karachi",
                                                })}
                                            </span>
                                            <span className="mx-2 text-slate-300">|</span>
                                            <span className="font-bold text-teal-800">{apt.patient.name}</span>
                                            <span className="text-slate-500 ml-2">
                                                {apt.treatment.name} ({apt.treatment.durationMin}m)
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                                                {apt.status}
                                            </span>
                                            <Link
                                                href={`/doctor/patients/${apt.patient.id}`}
                                                className="text-teal-700 font-bold hover:underline"
                                            >
                                                Open Chart
                                            </Link>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
