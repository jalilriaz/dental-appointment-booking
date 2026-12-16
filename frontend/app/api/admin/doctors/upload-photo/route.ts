import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireActionRole } from "@/lib/auth/permissions";

const ALLOWED_MIME_TYPES = new Map<string, string>([
    ["image/jpeg", ".jpg"],
    ["image/png", ".png"],
    ["image/webp", ".webp"],
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

// Required role: ADMIN
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const form = await req.formData();
        const file = form.get("file");
        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No image file provided." }, { status: 400 });
        }

        const ext = ALLOWED_MIME_TYPES.get(file.type);
        if (!ext) {
            return NextResponse.json(
                { error: "Invalid image format. Only JPG, PNG, and WEBP are allowed." },
                { status: 400 }
            );
        }

        if (file.size <= 0 || file.size > MAX_BYTES) {
            return NextResponse.json(
                { error: "Image size must be between 1 byte and 5 MB." },
                { status: 400 }
            );
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
        const isPng =
            buffer.length >= 4 &&
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47;
        const isWebp =
            buffer.length >= 12 &&
            buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
            buffer.subarray(8, 12).toString("ascii") === "WEBP";

        if (!isJpeg && !isPng && !isWebp) {
            return NextResponse.json(
                { error: "File content does not match a valid JPG, PNG, or WEBP image." },
                { status: 400 }
            );
        }

        const uploadDir = path.resolve(process.cwd(), "public/uploads/doctors");
        await fs.mkdir(uploadDir, { recursive: true });

        const filename = `doctor-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
        await fs.writeFile(path.join(uploadDir, filename), buffer);

        return NextResponse.json({ url: `/uploads/doctors/${filename}` });
    } catch {
        return NextResponse.json({ error: "Failed to upload doctor photo." }, { status: 500 });
    }
}
