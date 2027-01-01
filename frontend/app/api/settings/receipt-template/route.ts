import { safeMessage } from "@/lib/safeError";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { mergeReceiptTemplate, receiptTemplateSchema } from "@/lib/services/receiptTemplate";

// Required role: ADMIN or STAFF (read active receipt template)
export async function GET() {
    const auth = await requireActionRole(["ADMIN", "STAFF"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const settings = await prisma.systemSettings.findUnique({
        where: { id: "settings" },
        select: { receiptTemplate: true, receiptFooter: true },
    });

    const template = mergeReceiptTemplate(settings?.receiptTemplate);
    if (!template.footerNote && settings?.receiptFooter) {
        template.footerNote = settings.receiptFooter;
    }

    return NextResponse.json({ template });
}

// Required role: ADMIN (update customizable receipt template)
export async function PUT(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json().catch(() => ({}));
        const parsed = receiptTemplateSchema.safeParse(body.template ?? body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid receipt template settings." },
                { status: 400 }
            );
        }

        const existing = await prisma.systemSettings.findUnique({
            where: { id: "settings" },
            select: { receiptTemplate: true },
        });

        await prisma.systemSettings.upsert({
            where: { id: "settings" },
            update: {
                receiptTemplate: parsed.data as object,
                ...(parsed.data.footerNote ? { receiptFooter: parsed.data.footerNote } : {}),
            },
            create: {
                id: "settings",
                receiptTemplate: parsed.data as object,
                ...(parsed.data.footerNote ? { receiptFooter: parsed.data.footerNote } : {}),
            },
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "UPDATE_RECEIPT_TEMPLATE",
            entity: "SystemSettings",
            entityId: "settings",
            oldValue: (existing?.receiptTemplate as Record<string, unknown> | null) ?? null,
            newValue: {
                preset: parsed.data.preset,
                paperSize: parsed.data.paperSize,
                showLogo: parsed.data.showLogo,
                showQuantityColumns: parsed.data.showQuantityColumns,
                showAmountInWords: parsed.data.showAmountInWords,
                showSignatureLine: parsed.data.showSignatureLine,
            },
        });

        return NextResponse.json({ success: true, template: parsed.data });
    } catch (err) {
        return NextResponse.json(
            { error: safeMessage(err, "Failed to save receipt template.") },
            { status: 500 }
        );
    }
}
