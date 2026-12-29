import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { getAgingReport } from "@/lib/data/agingReport";
import { normalizePageParams, paginateArray } from "@/lib/data/pagination";

// Required role: ADMIN or STAFF
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const url = new URL(req.url);
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const { page, pageSize } = normalizePageParams(url.searchParams.get("page"), url.searchParams.get("pageSize"));

    const aging = await getAgingReport();
    const filtered = search
        ? aging.rows.filter(
              (r) =>
                  r.patientName.toLowerCase().includes(search) ||
                  (r.patientPhone || "").toLowerCase().includes(search) ||
                  r.treatmentName.toLowerCase().includes(search)
          )
        : aging.rows;

    return NextResponse.json(paginateArray(filtered, page, pageSize));
}
