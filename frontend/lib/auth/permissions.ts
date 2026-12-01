import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { decrypt } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
    authorizeRoles,
    computeEffectiveRoles,
    deriveActiveRole,
    ELEVATION_TTL_MS,
    getLandingPathForRoles,
    getLandingPathForUser,
    isDualDoctorAdmin,
    type AppRole,
    type VerifiedSessionUser,
} from "./role-permissions";

export * from "./role-permissions";

/** Per-request cached DB user load for RSC + Server Actions. Never caches across requests. */
const loadVerifiedUserForToken = cache(async (token: string): Promise<VerifiedSessionUser | null> => {
    try {
        const payload = await decrypt(token);
        if (!payload?.id || typeof payload.id !== "string" || !Array.isArray(payload.roles)) return null;
        const user = await prisma.user.findUnique({
            where: { id: payload.id },
            select: {
                id: true, role: true, roles: true, adminElevatedUntil: true, email: true, name: true,
                isActive: true, deletedAt: true, tokenVersion: true, mustChangePassword: true, googleCalendarConnected: true,
            },
        });
        if (!user || !user.isActive || user.deletedAt) return null;
        if (user.tokenVersion !== Number(payload.tokenVersion ?? 0)) return null;

        const effectiveRoles = computeEffectiveRoles(user.role, user.roles);
        const { activeRole, isAdminElevated, requiresAdminElevation } = deriveActiveRole(effectiveRoles, user.adminElevatedUntil);
        return {
            id: user.id,
            role: user.role as AppRole,
            roles: effectiveRoles,
            activeRole,
            isDualDoctorAdmin: effectiveRoles.includes("DOCTOR") && effectiveRoles.includes("ADMIN"),
            isAdminElevated,
            adminElevatedUntil: user.adminElevatedUntil ? user.adminElevatedUntil.toISOString() : null,
            requiresAdminElevation,
            landingPath: getLandingPathForRoles(effectiveRoles),
            email: user.email,
            name: user.name,
            googleCalendarConnected: user.googleCalendarConnected,
            mustChangePassword: user.mustChangePassword,
        };
    } catch {
        return null;
    }
});

export async function extendAdminElevationIfActive(userId: string): Promise<void> {
    await prisma.user.updateMany({
        where: { id: userId, adminElevatedUntil: { gt: new Date() } },
        data: { adminElevatedUntil: new Date(Date.now() + ELEVATION_TTL_MS) },
    });
}

export async function clearAdminElevation(userId: string): Promise<void> {
    await prisma.user.updateMany({ where: { id: userId }, data: { adminElevatedUntil: null } });
}

/** Reads HTTP-only session cookie, verifies JWT + DB user state, and derives active role. */
export async function getServerUser(): Promise<VerifiedSessionUser | null> {
    const cookieStore = await cookies();
    const token = cookieStore.get("session")?.value;
    return token ? loadVerifiedUserForToken(token) : null;
}

/** Server Component / page guard: enforces session, active role, and admin elevation. */
export async function requireRole(
    allowedRoles: readonly AppRole[],
    options?: { callbackUrl?: string; redirectTo?: string; allowPasswordChange?: boolean; extendElevation?: boolean; allowDualDoctor?: boolean }
): Promise<VerifiedSessionUser> {
    const user = await getServerUser();
    if (!user) {
        const target = options?.redirectTo || (options?.callbackUrl
            ? `/login?callbackUrl=${encodeURIComponent(options.callbackUrl)}`
            : "/login");
        redirect(target);
    }
    if (user.mustChangePassword && !options?.allowPasswordChange) redirect("/change-password");

    const decision = authorizeRoles(user, allowedRoles);
    const dualDoctorPageAllowed = Boolean(options?.allowDualDoctor && user.isDualDoctorAdmin && allowedRoles.includes("DOCTOR"));
    if (!decision.allowed && !dualDoctorPageAllowed) {
        if (decision.code === "ADMIN_ELEVATION_REQUIRED") {
            const cb = options?.callbackUrl ? `?callbackUrl=${encodeURIComponent(options.callbackUrl)}` : "";
            redirect(`/admin/unlock${cb}`);
        }
        redirect(options?.redirectTo || getLandingPathForUser(user));
    }
    if (decision.allowed && decision.usedAdminElevation && options?.extendElevation !== false) {
        await extendAdminElevationIfActive(user.id).catch(() => {});
    }
    return user;
}

/** Guard for `/admin/unlock` re-authentication screen. */
export async function requireAdminElevationCandidate(callbackUrl?: string): Promise<VerifiedSessionUser> {
    const user = await getServerUser();
    if (!user) redirect(`/login${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`);
    if (user.mustChangePassword) redirect("/change-password");
    if (!isDualDoctorAdmin(user)) redirect(getLandingPathForUser(user));
    if (user.isAdminElevated) redirect(callbackUrl && callbackUrl.startsWith("/admin") ? callbackUrl : "/admin");
    return user;
}

/** Server Action / Next API route guard without NEXT_REDIRECT throws. */
export async function requireActionRole(
    allowedRoles: readonly AppRole[]
): Promise<{ ok: true; user: VerifiedSessionUser } | { ok: false; error: string; status: 401 | 403 }> {
    const user = await getServerUser();
    if (!user) return { ok: false, error: "Unauthorized: Please sign in to continue.", status: 401 };
    const decision = authorizeRoles(user, allowedRoles);
    if (!decision.allowed) {
        const msg = decision.code === "ADMIN_ELEVATION_REQUIRED"
            ? "Admin elevation required. Please re-enter your password."
            : "Forbidden: Insufficient permissions for this action.";
        return { ok: false, error: msg, status: 403 };
    }
    if (decision.usedAdminElevation) await extendAdminElevationIfActive(user.id).catch(() => {});
    return { ok: true, user };
}
