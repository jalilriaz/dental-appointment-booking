import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import WalkInRegistration from "@/components/admin/WalkInRegistration";

export default async function AdminBookPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/book" });

    const treatments = await prisma.treatment.findMany({
        where: { isActive: true, deletedAt: null },
        orderBy: { name: "asc" },
        select: {
            id: true,
            name: true,
            price: true,
            durationMin: true,
        },
    });

    return (
        <div className="max-w-5xl mx-auto space-y-8">
            <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] text-xs font-bold mb-2">
                    <span className="size-2 rounded-full bg-[#0A0A0A]" />
                    <span>Clinical Scheduling Desk</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">
                    Book Appointment
                </h1>
                <p className="text-xs sm:text-sm text-[#666666] font-medium mt-1">
                    Search registered patients or register a new walk-in patient and assign an operatory slot.
                </p>
            </div>

            <WalkInRegistration treatments={treatments} />
        </div>
    );
}
