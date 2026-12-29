import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { getKarachiDateKey } from "@/lib/format";
import { shiftDateKey } from "@/lib/karachi-date";
import {
    getAgingReport,
    getPaginatedProfitExpenses,
    getPaginatedProfitLabOrders,
    getPaginatedProfitPayments,
    getProfitReport,
} from "@/lib/data/financeReports";
import { getAppointmentReport, getPaginatedAppointments, getRetentionReport } from "@/lib/data/clinicalReports";
import { normalizePageParams, paginateArray } from "@/lib/data/pagination";

// Required role: ADMIN
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const url = new URL(req.url);
    const todayKey = getKarachiDateKey(new Date());
    const start = url.searchParams.get("start") || shiftDateKey(todayKey, -30);
    const end = url.searchParams.get("end") || todayKey;
    const doctorId = url.searchParams.get("doctorId") || undefined;
    const type = url.searchParams.get("type") || "all";
    const section = url.searchParams.get("section");
    const search = url.searchParams.get("search") || undefined;
    const method = url.searchParams.get("method") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const { page, pageSize } = normalizePageParams(url.searchParams.get("page"), url.searchParams.get("pageSize"));

    // Fast server-side paginated ledger endpoints
    if (section === "payments") {
        return NextResponse.json(
            await getPaginatedProfitPayments({ startDateKey: start, endDateKey: end, doctorId, method, search, page, pageSize })
        );
    }
    if (section === "labOrders") {
        return NextResponse.json(
            await getPaginatedProfitLabOrders({ startDateKey: start, endDateKey: end, doctorId, page, pageSize })
        );
    }
    if (section === "expenses") {
        return NextResponse.json(
            await getPaginatedProfitExpenses({ startDateKey: start, endDateKey: end, page, pageSize })
        );
    }
    if (section === "appointments") {
        return NextResponse.json(
            await getPaginatedAppointments({ startDateKey: start, endDateKey: end, doctorId, status, search, page, pageSize })
        );
    }
    if (section === "aging") {
        const aging = await getAgingReport();
        return NextResponse.json(paginateArray(aging.rows, page, pageSize));
    }
    if (section === "retention") {
        const ret = await getRetentionReport(start, end);
        return NextResponse.json(paginateArray(ret.overdueRecall, page, pageSize));
    }

    if (type === "profit") return NextResponse.json(await getProfitReport(start, end, doctorId));
    if (type === "aging") return NextResponse.json(await getAgingReport());
    if (type === "appointments") return NextResponse.json(await getAppointmentReport(start, end, doctorId));
    if (type === "retention") return NextResponse.json(await getRetentionReport(start, end));

    const [profit, aging, appointments, retention] = await Promise.all([
        getProfitReport(start, end, doctorId),
        getAgingReport(),
        getAppointmentReport(start, end, doctorId),
        getRetentionReport(start, end),
    ]);
    return NextResponse.json({ profit, aging, appointments, retention });
}
