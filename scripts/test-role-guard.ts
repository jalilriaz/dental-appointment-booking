import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const ALLOWED_FILES = new Set([
    "backend/src/lib/permissions.ts",
    "frontend/lib/auth/permissions.ts",
    "frontend/lib/auth/role-permissions.ts",
    "backend/prisma/seed.ts",
]);

function walk(dir: string, out: string[] = []): string[] {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (["node_modules", ".next", "generated", "dist"].includes(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
}

const ROLE_ENUM = `(?:"|')(?:ADMIN|DOCTOR|STAFF|PATIENT)(?:"|')`;
const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
    { label: "Direct role === comparison", regex: new RegExp(`\\brole\\s*[!=]==?\\s*${ROLE_ENUM}`) },
    { label: "Direct role literal === role", regex: new RegExp(`${ROLE_ENUM}\\s*[!=]==?\\s*\\b[a-zA-Z0-9_?.]*role\\b`) },
    { label: "Role array .includes(user.role)", regex: new RegExp(`\\[\\s*${ROLE_ENUM}[^\\]]*\\]\\.includes\\([^)]*\\.role`) },
    { label: "Direct Prisma where role query", regex: new RegExp(`where:\\s*\\{[^\\n]*\\brole:\\s*(?:${ROLE_ENUM}|\\{\\s*in:)`) },
];

export function runDirectRoleGuardTest(): { checkedFiles: number; violations: string[] } {
    const files = [
        ...walk(path.join(ROOT, "backend/src")),
        ...walk(path.join(ROOT, "frontend")),
    ];
    const violations: string[] = [];

    for (const file of files) {
        const rel = path.relative(ROOT, file).replace(/\\/g, "/");
        if (ALLOWED_FILES.has(rel)) continue;
        const lines = fs.readFileSync(file, "utf8").split("\n");
        lines.forEach((line, idx) => {
            if (line.includes("bookedBy") || line.includes("doctor.role") || line.includes("doc.role")) return;
            for (const { label, regex } of FORBIDDEN_PATTERNS) {
                if (regex.test(line)) {
                    violations.push(`${rel}:${idx + 1} [${label}] -> ${line.trim()}`);
                }
            }
        });
    }
    return { checkedFiles: files.length, violations };
}

if (require.main === module) {
    const res = runDirectRoleGuardTest();
    console.log(`GUARD_SCAN: checked=${res.checkedFiles}, violations=${res.violations.length}`);
    if (res.violations.length > 0) {
        res.violations.forEach((v) => console.error("VIOLATION:", v));
        process.exit(1);
    }
}
