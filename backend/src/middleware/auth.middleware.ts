import { Request, Response, NextFunction } from "express";
import { authenticate } from "../lib/auth";
import {
    authorizeRoles,
    extendAdminElevationIfActive,
    type ResolvedAuthUser,
} from "../lib/permissions";

export type AuthenticatedUser = ResolvedAuthUser;

declare global {
    namespace Express {
        interface Request {
            user?: AuthenticatedUser | null;
        }
    }
}

export function extractToken(req: Request): string | undefined {
    if (req.cookies && req.cookies.session) {
        return req.cookies.session;
    }
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        return authHeader.substring(7).trim();
    }
    return undefined;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
    try {
        const token = extractToken(req);
        if (token) {
            req.user = await authenticate(token);
        }
    } catch {
        req.user = null;
    }
    next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
    try {
        const token = extractToken(req);
        if (!token) {
            return res.status(401).json({ error: "Unauthorized: No token provided" });
        }
        const user = await authenticate(token);
        if (!user) {
            return res.status(401).json({ error: "Unauthorized: Invalid or expired session" });
        }
        req.user = user;
        next();
    } catch {
        return res.status(401).json({ error: "Unauthorized" });
    }
}

function buildRoleGuard(extendElevation: boolean, allowedRoles: string[]) {
    return async (req: Request, res: Response, next: NextFunction) => {
        const decision = authorizeRoles(req.user, allowedRoles);
        if (!decision.allowed) {
            if (decision.code === "UNAUTHENTICATED") {
                return res.status(401).json({ error: "Unauthorized" });
            }
            if (decision.code === "ADMIN_ELEVATION_REQUIRED") {
                return res.status(403).json({
                    error: "Admin elevation required. Please re-enter your password.",
                    code: "ADMIN_ELEVATION_REQUIRED",
                });
            }
            return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
        }
        const isBackgroundPoll = req.method === "GET" && req.headers["x-background-poll"] === "1";
        if (extendElevation && !isBackgroundPoll && decision.usedAdminElevation && req.user) {
            await extendAdminElevationIfActive(req.user.id).catch(() => {});
        }
        next();
    };
}

export const requireRole = (...allowedRoles: string[]) => buildRoleGuard(true, allowedRoles);
export const requireRoleNoExtend = (...allowedRoles: string[]) => buildRoleGuard(false, allowedRoles);
