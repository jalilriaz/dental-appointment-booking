import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { doctorCanAccessPatient } from "@/lib/auth/doctorScope";
import { fetchPatientFileWithAudit } from "@/lib/services/secureFiles";

// Required role: ADMIN or DOCTOR (own patients only; STAFF receives 403)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireActionRole(["ADMIN", "DOCTOR"]);
    if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    try {
        const { id } = await params;
        // Check ownership first, so a refused doctor is not logged as having viewed the file
        if (auth.user.role === "DOCTOR") {
            const target = await prisma.patientFile.findFirst({ where: { id, deletedAt: null }, select: { patientId: true } });
            if (!target) return NextResponse.json({ error: "File not found." }, { status: 404 });
            if (!auth.user.doctorId || !(await doctorCanAccessPatient(auth.user.doctorId, target.patientId))) {
                return NextResponse.json({ error: "Forbidden: Not your patient." }, { status: 403 });
            }
        }
        const isDownload = new URL(req.url).searchParams.get("download") === "1";
        const result = await fetchPatientFileWithAudit(
            id,
            auth.user.id,
            isDownload ? "download" : "view"
        );
        if (!result) {
            return NextResponse.json({ error: "File not found." }, { status: 404 });
        }
        const safeTitle = result.file.title.replace(/[^a-zA-Z0-9._-]/g, "_");
        const ext = result.file.mimeType === "application/pdf"
            ? "pdf"
            : result.file.mimeType.split("/")[1] || "bin";

        return new NextResponse(new Uint8Array(result.buffer), {
            status: 200,
            headers: {
                "Content-Type": result.file.mimeType,
                "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeTitle}.${ext}"`,
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store, max-age=0",
            },
        });
    } catch {
        return NextResponse.json({ error: "Failed to read secure file." }, { status: 500 });
    }
}
