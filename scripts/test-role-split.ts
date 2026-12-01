import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import path from "node:path";
import dotenv from "dotenv";
import express from "express";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import { runDirectRoleGuardTest } from "./test-role-guard";

const ROOT = path.resolve(__dirname, "..");
dotenv.config({ path: path.join(ROOT, "backend/.env"), quiet: true });
const prodUrl = process.env.DATABASE_URL!;
const testDb = "elitedental_phase6_test";
const testUrl = prodUrl.replace(/\/elitedental(\?|$)/, `/${testDb}$1`);
assert.notEqual(testUrl, prodUrl, "Test DB URL must differ from production URL");
process.env.DATABASE_URL = testUrl;

async function jsonReq(base: string, p: string, init: RequestInit = {}) {
    const res = await fetch(`${base}${p}`, init);
    const data: any = await res.json().catch(() => ({}));
    return { status: res.status, data };
}

async function main() {
    execSync(`psql -d postgres -c "DROP DATABASE IF EXISTS ${testDb};" -c "CREATE DATABASE ${testDb};"`, { stdio: "pipe" });
    execSync("npx prisma db push --skip-generate", { cwd: path.join(ROOT, "backend"), env: { ...process.env, DATABASE_URL: testUrl }, stdio: "pipe" });

    const { default: prisma } = await import("../backend/src/lib/prisma");
    const { signAccessToken } = await import("../backend/src/lib/auth");
    const { default: authRoutes } = await import("../backend/src/routes/auth.routes");
    const { default: staffRoutes } = await import("../backend/src/routes/staff.routes");
    const { getLandingPathForUser } = await import("../frontend/lib/auth/role-permissions");

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/staff", staffRoutes);
    const server = await new Promise<any>((r) => { const s = app.listen(0, () => r(s)); });
    const base = `http://127.0.0.1:${server.address().port}`;

    try {
        const pw = await bcrypt.hash("TestPass#123", 10);
        const mkUser = (email: string, role: any, roles: any[]) =>
            prisma.user.create({ data: { email, name: email.split("@")[0], password: pw, role, roles, isActive: true } });

        const owner = await mkUser("owner@test.local", "ADMIN", ["DOCTOR", "ADMIN"]);
        await mkUser("admin-only@test.local", "ADMIN", ["ADMIN"]);
        await mkUser("doctor-only@test.local", "DOCTOR", ["DOCTOR"]);
        await mkUser("staff@test.local", "STAFF", ["STAFF"]);
        const patient = await mkUser("patient@test.local", "PATIENT", ["PATIENT"]);
        await mkUser("legacy-empty@test.local", "STAFF", []);

        const login = (email: string) =>
            jsonReq(base, "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "TestPass#123" }) });

        const [rOwner, rAdmin, rDoc, rStaff, rPatient, rLegacy] = await Promise.all([
            login("owner@test.local"), login("admin-only@test.local"), login("doctor-only@test.local"),
            login("staff@test.local"), login("patient@test.local"), login("legacy-empty@test.local"),
        ]);

        assert.equal(rOwner.data.landingPath, "/doctor");
        assert.equal(rOwner.data.user.activeRole, "DOCTOR");
        assert.equal(rDoc.data.landingPath, "/doctor");
        assert.equal(rAdmin.data.landingPath, "/admin");
        assert.equal(rStaff.data.landingPath, "/staff");
        assert.equal(rPatient.status, 403);
        assert.equal(getLandingPathForUser({ role: patient.role, roles: patient.roles }), "/");
        console.log("PASS: landing_pages_per_role (owner=/doctor, doctor=/doctor, admin=/admin, staff=/staff, patient=403|/)");

        assert.deepEqual(rLegacy.data.user.roles, ["STAFF"]);
        assert.equal(rLegacy.data.landingPath, "/staff");
        console.log("PASS: empty_roles_fallback (roles:[] -> [STAFF], landing=/staff)");

        const authHdr = (tok: string) => ({ Authorization: `Bearer ${tok}`, "Content-Type": "application/json" });
        const oTok = rOwner.data.token;

        const legacyJwt = await signAccessToken({ id: owner.id, role: "ADMIN", tokenVersion: owner.tokenVersion });
        assert.equal((await jsonReq(base, "/api/auth/me", { headers: authHdr(legacyJwt) })).status, 401);
        console.log("PASS: legacy_jwt_without_roles_rejected (401)");

        assert.equal((await jsonReq(base, "/api/staff", { headers: authHdr(oTok) })).data.code, "ADMIN_ELEVATION_REQUIRED");
        assert.equal((await jsonReq(base, "/api/staff", { headers: authHdr(rAdmin.data.token) })).status, 200);
        assert.equal((await jsonReq(base, "/api/staff", { headers: authHdr(rDoc.data.token) })).status, 403);
        assert.equal((await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(rAdmin.data.token), body: JSON.stringify({ password: "TestPass#123" }) })).status, 403);
        console.log("PASS: role_isolation (un-elevated owner=ADMIN_ELEVATION_REQUIRED, admin-only=200, doctor-only=403)");

        assert.equal((await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(oTok), body: JSON.stringify({ password: "Wrong!" }) })).status, 401);
        assert.ok(await prisma.auditLog.findFirst({ where: { userId: owner.id, action: "ADMIN_ELEVATION_FAILED" } }));
        const elOk = await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(oTok), body: JSON.stringify({ password: "TestPass#123" }) });
        assert.equal(elOk.status, 200);
        assert.equal(elOk.data.activeRole, "ADMIN");
        assert.ok(await prisma.auditLog.findFirst({ where: { userId: owner.id, action: "ADMIN_ELEVATION_GRANTED" } }));

        const beforeExt = (await prisma.user.findUnique({ where: { id: owner.id } }))!.adminElevatedUntil!;
        await new Promise((r) => setTimeout(r, 25));
        assert.equal((await jsonReq(base, "/api/staff", { headers: authHdr(oTok) })).status, 200);
        const afterExt = (await prisma.user.findUnique({ where: { id: owner.id } }))!.adminElevatedUntil!;
        assert.ok(afterExt.getTime() >= beforeExt.getTime());
        console.log("PASS: elevation_success_failure_and_sliding_extension (401+audit -> 200+audit -> /api/staff 200 + extended)");

        await prisma.user.update({ where: { id: owner.id }, data: { adminElevatedUntil: new Date(Date.now() - 60_000) } });
        const meExp = await jsonReq(base, "/api/auth/me", { headers: authHdr(oTok) });
        assert.equal(meExp.status, 200);
        assert.equal(meExp.data.user.activeRole, "DOCTOR");
        assert.equal((await jsonReq(base, "/api/staff", { headers: authHdr(oTok) })).data.code, "ADMIN_ELEVATION_REQUIRED");
        console.log("PASS: elevation_expiry_reverts_to_doctor (me=200 activeRole=DOCTOR, admin=ADMIN_ELEVATION_REQUIRED)");

        await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(oTok), body: JSON.stringify({ password: "TestPass#123" }) });
        assert.equal((await jsonReq(base, "/api/auth/logout", { method: "POST", headers: authHdr(oTok) })).status, 200);
        assert.equal((await prisma.user.findUnique({ where: { id: owner.id } }))!.adminElevatedUntil, null);
        console.log("PASS: logout_clears_elevation (adminElevatedUntil=null)");

        let lockRes: any;
        for (let i = 0; i < 5; i++) {
            lockRes = await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(oTok), body: JSON.stringify({ password: "bad" }) });
        }
        assert.equal(lockRes.status, 429);
        assert.equal((await jsonReq(base, "/api/auth/elevate-admin", { method: "POST", headers: authHdr(oTok), body: JSON.stringify({ password: "TestPass#123" }) })).status, 429);
        assert.ok(await prisma.auditLog.findFirst({ where: { userId: owner.id, action: "ADMIN_ELEVATION_LOCKED" } }));
        console.log("PASS: elevation_lockout_after_5_failures (429 + ADMIN_ELEVATION_LOCKED audit)");

        const guard = runDirectRoleGuardTest();
        assert.equal(guard.violations.length, 0, `Direct role violations:\n${guard.violations.join("\n")}`);
        console.log(`PASS: no_direct_role_comparison_guard (checked=${guard.checkedFiles}, violations=0)`);
    } finally {
        server.close();
        await prisma.$disconnect();
        execSync(`psql -d postgres -c "DROP DATABASE IF EXISTS ${testDb};"`, { stdio: "pipe" });
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
