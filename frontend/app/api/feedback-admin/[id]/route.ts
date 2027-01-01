import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";
import { feedbackAdminUpdateSchema } from "@/lib/validations/polish";
import { deleteFeedbackEntry, updateFeedbackEntry } from "@/lib/services/feedbackAdmin";

// Required role: ADMIN (approve/reject review or add clinic response)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    const parsed = feedbackAdminUpdateSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "Invalid feedback update." }, { status: 400 });

    try {
        const feedback = await updateFeedbackEntry(id, parsed.data, auth.user.id);
        return NextResponse.json({ feedback });
    } catch (err) {
        return NextResponse.json(
            { error: safeMessage(err, "Failed to update feedback.") },
            { status: 404 }
        );
    }
}

// Required role: ADMIN (permanently delete a rejected/unwanted review)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    try {
        await deleteFeedbackEntry(id, auth.user.id);
        return NextResponse.json({ success: true });
    } catch (err) {
        return NextResponse.json(
            { error: safeMessage(err, "Failed to delete feedback.") },
            { status: 404 }
        );
    }
}
