import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActionRole } from "@/lib/auth/permissions";
import { getKarachiDateKey } from "@/lib/format";
import { createExpense } from "@/lib/services/expenses";

const pettyCashSchema = z.object({
    title: z.string().trim().min(2, "Description is required").max(120),
    category: z.enum(["SUPPLIES", "MAINTENANCE", "UTILITIES", "OTHER"]).default("SUPPLIES"),
    amount: z.coerce.number().int().min(1, "Amount must be at least Rs. 1").max(100000, "Petty cash limit is Rs. 100,000"),
    vendor: z.string().trim().max(120).optional().nullable(),
    notes: z.string().trim().max(300).optional().nullable(),
});

// Required role: ADMIN or STAFF (logs today's CASH drawer outlay; locked if day is APPROVED)
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const parsed = pettyCashSchema.safeParse(await req.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid petty cash payload." },
                { status: 400 }
            );
        }

        const todayKey = getKarachiDateKey(new Date());
        const expense = await createExpense(
            {
                title: parsed.data.title,
                category: parsed.data.category,
                amount: parsed.data.amount,
                method: "CASH",
                expenseDate: todayKey,
                vendor: parsed.data.vendor || undefined,
                notes: parsed.data.notes ? `[Front Desk Petty Cash] ${parsed.data.notes}` : "[Front Desk Petty Cash]",
            },
            auth.user.id
        );

        revalidatePath("/staff/closing");
        revalidatePath("/admin/closing");
        revalidatePath("/admin/expenses");
        revalidatePath("/admin/revenue");

        return NextResponse.json({ success: true, expense }, { status: 201 });
    } catch (err) {
        const msg = safeMessage(err, "Failed to record petty cash outlay");
        return NextResponse.json({ error: msg }, { status: msg.includes("closed and locked") ? 409 : 500 });
    }
}
