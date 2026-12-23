import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { requireDoctorContext } from "@/lib/auth/doctorScope";

export const dynamic = "force-dynamic";

// Ultra-lightweight appointment version stamp for zero-flicker live sync across portals.
// Scoped by role: DOCTOR sees only their own doctorId aggregate; ADMIN/STAFF see clinic-wide.
export async function GET() {
    const auth = await requireActionRole(["ADMIN", "STAFF", "DOCTOR"]);
    if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let where: { doctorId?: string } = {};
    if (auth.user.role === "DOCTOR") {
        const ctx = await requireDoctorContext();
        if (!ctx.ok) {
            return NextResponse.json({ error: ctx.error }, { status: ctx.status });
        }
        where = { doctorId: ctx.doctorId };
    }

    const agg = await prisma.appointment.aggregate({
        where,
        _count: { _all: true },
        _max: { updatedAt: true, createdAt: true },
    });

    const count = agg._count._all;
    const maxUpdated = agg._max.updatedAt ? agg._max.updatedAt.getTime() : 0;
    const maxCreated = agg._max.createdAt ? agg._max.createdAt.getTime() : 0;
    const version = `${count}:${maxUpdated}:${maxCreated}`;

    return NextResponse.json(
        { version, count },
        {
            headers: {
                "Cache-Control": "no-store, no-cache, must-revalidate",
            },
        }
    );
}
