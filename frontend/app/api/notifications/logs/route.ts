import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { getPaginatedNotificationLogs } from "@/lib/data/notificationLogs";

// Required role: ADMIN
export async function GET(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { searchParams } = new URL(req.url);
    const data = await getPaginatedNotificationLogs({
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 15,
        status: searchParams.get("status") || "ALL",
        channel: searchParams.get("channel") || "ALL",
        q: searchParams.get("q") || "",
    });

    return NextResponse.json(data);
}
