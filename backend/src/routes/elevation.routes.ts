import { Router, Request, Response } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { verifyPassword } from "../lib/auth";
import { logAudit } from "../lib/audit";
import { checkRateLimit } from "../lib/rateLimit";
import { checkLoginLockout, recordLoginFailure, clearLoginFailures } from "../lib/loginLockout";
import { requireAuth } from "../middleware/auth.middleware";
import { clearAdminElevation, ELEVATION_TTL_MS, isDualDoctorAdmin } from "../lib/permissions";

const router = Router();
const elevateSchema = z.object({ password: z.string().min(1).max(250) });

function getClientIp(req: Request): string {
    return (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() || req.ip || "unknown";
}

// POST /api/auth/elevate-admin — Re-authenticate dual DOCTOR+ADMIN owner into 15-min admin mode
router.post("/elevate-admin", requireAuth, async (req: Request, res: Response) => {
    try {
        const sessionUser = req.user!;
        if (!isDualDoctorAdmin(sessionUser)) {
            return res.status(403).json({
                error: "Admin elevation is only required for dual Doctor + Admin accounts.",
            });
        }

        const clientIp = getClientIp(req);
        const rate = checkRateLimit(clientIp, "/api/auth/elevate-admin", {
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

        const dbUser = await prisma.user.findUnique({
            where: { id: sessionUser.id },
            select: { id: true, email: true, password: true, isActive: true, deletedAt: true },
        });
        if (!dbUser || !dbUser.password || !dbUser.isActive || dbUser.deletedAt) {
            return res.status(401).json({ error: "Account is inactive." });
        }

        const lockoutKey = (dbUser.email || dbUser.id).toLowerCase().trim();
        const lockout = await checkLoginLockout(lockoutKey, clientIp);
        if (lockout.locked) {
            const retryMin = Math.max(1, Math.ceil((lockout.retryAfterSeconds || 60) / 60));
            res.setHeader("Retry-After", String(lockout.retryAfterSeconds || 60));
            await logAudit({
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

        const valid = await verifyPassword(parsed.data.password, dbUser.password);
        if (!valid) {
            const failState = await recordLoginFailure(lockoutKey, clientIp);
            await logAudit({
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

        await clearLoginFailures(lockoutKey);
        const elevatedUntil = new Date(Date.now() + ELEVATION_TTL_MS);
        await prisma.user.update({
            where: { id: dbUser.id },
            data: { adminElevatedUntil: elevatedUntil },
        });

        await logAudit({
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
    } catch (error: any) {
        return res.status(500).json({ error: error?.message || "Failed to elevate admin session" });
    }
});

// POST /api/auth/de-elevate-admin — Exit admin mode and return to doctor workspace
router.post("/de-elevate-admin", requireAuth, async (req: Request, res: Response) => {
    try {
        await clearAdminElevation(req.user!.id);
        await logAudit({
            userId: req.user!.id,
            action: "ADMIN_ELEVATION_EXITED",
            entity: "Auth",
            entityId: req.user!.id,
            details: { actingRole: "DOCTOR" },
            ipAddress: getClientIp(req),
        });
        return res.json({ success: true, activeRole: "DOCTOR", redirect: "/doctor" });
    } catch {
        return res.status(500).json({ error: "Failed to exit admin mode" });
    }
});

export default router;
