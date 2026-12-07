"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = __importDefault(require("../lib/prisma"));
const auth_1 = require("../lib/auth");
const audit_1 = require("../lib/audit");
const rateLimit_1 = require("../lib/rateLimit");
const loginLockout_1 = require("../lib/loginLockout");
const auth_middleware_1 = require("../middleware/auth.middleware");
const permissions_1 = require("../lib/permissions");
const router = (0, express_1.Router)();
const elevateSchema = zod_1.z.object({ password: zod_1.z.string().min(1).max(250) });
function getClientIp(req) {
    return req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.ip || "unknown";
}
// POST /api/auth/elevate-admin — Re-authenticate dual DOCTOR+ADMIN owner into 15-min admin mode
router.post("/elevate-admin", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        const sessionUser = req.user;
        if (!(0, permissions_1.isDualDoctorAdmin)(sessionUser)) {
            return res.status(403).json({
                error: "Admin elevation is only required for dual Doctor + Admin accounts.",
            });
        }
        const clientIp = getClientIp(req);
        const rate = (0, rateLimit_1.checkRateLimit)(clientIp, "/api/auth/elevate-admin", {
            limit: process.env.NODE_ENV === "production" ? 10 : 20,
            windowMs: 60_000,
        });
        Object.entries(rate.headers).forEach(([k, v]) => res.setHeader(k, v));
        if (!rate.success) {
            return res.status(429).json({ error: "Too many elevation attempts. Please wait a minute and try again." });
        }
        const parsed = elevateSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ error: "Password is required." });
        }
        const dbUser = await prisma_1.default.user.findUnique({
            where: { id: sessionUser.id },
            select: { id: true, email: true, password: true, isActive: true, deletedAt: true },
        });
        if (!dbUser || !dbUser.password || !dbUser.isActive || dbUser.deletedAt) {
            return res.status(401).json({ error: "Account is inactive." });
        }
        const lockoutKey = (dbUser.email || dbUser.id).toLowerCase().trim();
        const lockout = await (0, loginLockout_1.checkLoginLockout)(lockoutKey, clientIp);
        if (lockout.locked) {
            const retryMin = Math.max(1, Math.ceil((lockout.retryAfterSeconds || 60) / 60));
            res.setHeader("Retry-After", String(lockout.retryAfterSeconds || 60));
            await (0, audit_1.logAudit)({
                userId: dbUser.id,
                action: "ADMIN_ELEVATION_LOCKED",
                entity: "Auth",
                entityId: dbUser.id,
                details: { actingRole: "DOCTOR", retryAfterSeconds: lockout.retryAfterSeconds },
                ipAddress: clientIp,
            });
            return res.status(429).json({
                error: `Too many failed password attempts. Try again in ${retryMin} minute(s).`,
            });
        }
        const valid = await (0, auth_1.verifyPassword)(parsed.data.password, dbUser.password);
        if (!valid) {
            const failState = await (0, loginLockout_1.recordLoginFailure)(lockoutKey, clientIp);
            await (0, audit_1.logAudit)({
                userId: dbUser.id,
                action: "ADMIN_ELEVATION_FAILED",
                entity: "Auth",
                entityId: dbUser.id,
                details: { actingRole: "DOCTOR", lockedNow: failState.locked },
                ipAddress: clientIp,
            });
            if (failState.locked) {
                res.setHeader("Retry-After", String(failState.retryAfterSeconds || 60));
                return res.status(429).json({
                    error: "Too many failed password attempts. Elevation temporarily locked for 15 minutes.",
                });
            }
            return res.status(401).json({ error: "Incorrect password." });
        }
        await (0, loginLockout_1.clearLoginFailures)(lockoutKey);
        const elevatedUntil = new Date(Date.now() + permissions_1.ELEVATION_TTL_MS);
        await prisma_1.default.user.update({
            where: { id: dbUser.id },
            data: { adminElevatedUntil: elevatedUntil },
        });
        await (0, audit_1.logAudit)({
            userId: dbUser.id,
            action: "ADMIN_ELEVATION_GRANTED",
            entity: "Auth",
            entityId: dbUser.id,
            details: { actingRole: "ADMIN", elevatedUntil: elevatedUntil.toISOString() },
            ipAddress: clientIp,
        });
        return res.json({
            success: true,
            activeRole: "ADMIN",
            elevatedUntil: elevatedUntil.toISOString(),
        });
    }
    catch (error) {
        return res.status(500).json({ error: error?.message || "Failed to elevate admin session" });
    }
});
// POST /api/auth/de-elevate-admin — Exit admin mode and return to doctor workspace
router.post("/de-elevate-admin", auth_middleware_1.requireAuth, async (req, res) => {
    try {
        await (0, permissions_1.clearAdminElevation)(req.user.id);
        await (0, audit_1.logAudit)({
            userId: req.user.id,
            action: "ADMIN_ELEVATION_EXITED",
            entity: "Auth",
            entityId: req.user.id,
            details: { actingRole: "DOCTOR" },
            ipAddress: getClientIp(req),
        });
        return res.json({ success: true, activeRole: "DOCTOR", redirect: "/doctor" });
    }
    catch {
        return res.status(500).json({ error: "Failed to exit admin mode" });
    }
});
exports.default = router;
//# sourceMappingURL=elevation.routes.js.map