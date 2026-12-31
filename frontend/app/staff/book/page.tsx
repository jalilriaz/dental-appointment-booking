import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import WalkInRegistration from "@/components/admin/WalkInRegistration";

export default async function StaffBookingPage() {
    await requireRole(["ADMIN", "STAFF"], { callbackUrl: "/staff/book" });

    // Fetch active non-archived treatments from DB (same as admin walk-in)
    const treatments = await prisma.treatment.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { name: "asc" },
    });

    const formattedTreatments = treatments.map((t) => ({
        id: t.id,
        name: t.name,
        price: t.price,
        durationMin: t.durationMin,
    }));

    return (
        <div className="max-w-5xl mx-auto w-full space-y-6 sm:space-y-8 font-sans">
            {/* Reception Intake Hero Banner */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#E7E2D8] pb-6">
                <div>
                    <div className="flex items-center gap-2.5 mb-1.5">
                        <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-extrabold uppercase tracking-widest text-[#8A5E00]">
                            Reception Desk · Patient Intake & Scheduling
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FFFDF2] text-[#8A5E00] border border-[#EADBC1] shadow-2xs">
                            Live Terminal
                        </span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-[#111111] tracking-tight font-sans">
                        Walk-In & Appointment Booking
                    </h1>
                    <p className="text-xs sm:text-sm text-[#666666] font-medium mt-1">
                        Search registered patients by MRN, phone or name, review treatment plans, or register new walk-in arrivals instantly.
                    </p>
                </div>

                {/* Telemetry Chips */}
                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                    <div className="px-3.5 py-2 rounded-2xl bg-white border border-[#E7E2D8] shadow-2xs flex items-center gap-2">
                        <span className="text-[11px] font-bold text-[#737373] uppercase">Catalog</span>
                        <span className="text-xs font-black text-[#111111]">{formattedTreatments.length} Procedures</span>
                    </div>
                    <div className="px-3.5 py-2 rounded-2xl bg-[#FFFDF2] border border-[#EADBC1] shadow-2xs flex items-center gap-2">
                        <span className="text-[11px] font-bold text-[#8A5E00] uppercase">Chairs Active</span>
                        <span className="text-xs font-black text-[#8A5E00]">4 Operatories (12–8 PM)</span>
                    </div>
                </div>
            </div>

            <WalkInRegistration treatments={formattedTreatments} />
        </div>
    );
}
