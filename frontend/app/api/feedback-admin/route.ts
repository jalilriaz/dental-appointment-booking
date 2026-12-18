import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { getFeedbackDashboardData } from "@/lib/services/feedbackAdmin";

// Required role: ADMIN
export async function GET() {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const data = await getFeedbackDashboardData();
    return NextResponse.json(data);
}
