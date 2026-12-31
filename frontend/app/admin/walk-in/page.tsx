import prisma from "@/lib/prisma";
import { requireRole } from "@/lib/auth/permissions";
import WalkInRegistration from "@/components/admin/WalkInRegistration";

export default async function WalkInPage() {
    await requireRole(["ADMIN"], { callbackUrl: "/admin/walk-in" });

    // Fetch active non-archived treatments from DB for internal triage desk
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFDF2] border border-[#EADBC1] text-[#8A5E00] text-xs font-bold mb-2">
                        <span className="size-2 rounded-full bg-[#0A0A0A]" />
                        <span>Front Desk Clinical Intake &amp; Triage</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">
                        Walk-In Patient Registration &amp; Triage
                    </h1>
                    <p className="text-xs sm:text-sm text-[#666666] font-medium mt-1">
                        Direct reception check-in, real-time procedural scheduling across all 4 operatories, and instant patient dossier lookup.
                    </p>
                </div>
            </div>

            <WalkInRegistration treatments={treatments} />
        </div>
    );
}
