import prisma from "@/lib/prisma";

export type AppRole = "ADMIN" | "DOCTOR" | "STAFF" | "PATIENT";
export const ELEVATION_TTL_MS = 15 * 60 * 1000;

export interface RoleSource {
    role: string;
    roles?: readonly string[] | null;
    adminElevatedUntil?: Date | null;
}

export interface ResolvedAuthUser {
    id: string;
    role: AppRole;
    roles: AppRole[];
    activeRole: AppRole;
    isDualDoctorAdmin: boolean;
    isAdminElevated: boolean;
    adminElevatedUntil: string | null;
    requiresAdminElevation: boolean;
    landingPath: string;
    email: string | null;
    name: string;
    mustChangePassword: boolean;
}

/** Computes effectiveRoles from User.roles when non-empty, falling back to [User.role]. */
export function computeEffectiveRoles(role: string, roles?: readonly string[] | null): AppRole[] {
    if (Array.isArray(roles) && roles.length > 0) {
        return Array.from(new Set(roles.map((r) => r.toUpperCase() as AppRole)));
    }
    return [role.toUpperCase() as AppRole];
}

export function hasEffectiveRole(source: Pick<RoleSource, "role" | "roles"> | null | undefined, target: AppRole): boolean {
    return Boolean(source && computeEffectiveRoles(source.role, source.roles).includes(target));
}

export function hasAnyEffectiveRole(
    source: Pick<RoleSource, "role" | "roles"> | null | undefined,
    allowed: readonly AppRole[]
): boolean {
    if (!source) return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return allowed.some((r) => effective.includes(r));
}

export const isDualDoctorAdmin = (source: Pick<RoleSource, "role" | "roles"> | null | undefined) =>
    hasEffectiveRole(source, "DOCTOR") && hasEffectiveRole(source, "ADMIN");

export function isPatientOnly(source: Pick<RoleSource, "role" | "roles"> | null | undefined): boolean {
    if (!source) return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return effective.length === 1 && effective[0] === "PATIENT";
}

export function getLandingPathForRoles(roles: readonly AppRole[]): string {
    if (roles.includes("DOCTOR")) return "/doctor";
    if (roles.includes("ADMIN")) return "/admin";
    if (roles.includes("STAFF")) return "/staff";
    return "/";
}

export function deriveActiveRole(
    effectiveRoles: readonly AppRole[],
    adminElevatedUntil: Date | null | undefined,
    now = new Date()
): { activeRole: AppRole; isAdminElevated: boolean; requiresAdminElevation: boolean } {
    const holdsDoctor = effectiveRoles.includes("DOCTOR");
    const holdsAdmin = effectiveRoles.includes("ADMIN");
    if (holdsDoctor && holdsAdmin) {
        const elevated = Boolean(adminElevatedUntil && adminElevatedUntil > now);
        return { activeRole: elevated ? "ADMIN" : "DOCTOR", isAdminElevated: elevated, requiresAdminElevation: !elevated };
    }
    if (holdsDoctor) return { activeRole: "DOCTOR", isAdminElevated: false, requiresAdminElevation: false };
    if (holdsAdmin) return { activeRole: "ADMIN", isAdminElevated: false, requiresAdminElevation: false };
    if (effectiveRoles.includes("STAFF")) return { activeRole: "STAFF", isAdminElevated: false, requiresAdminElevation: false };
    return { activeRole: "PATIENT", isAdminElevated: false, requiresAdminElevation: false };
}

export function resolveSessionContext(user: {
    id: string; role: string; roles?: readonly string[] | null; adminElevatedUntil?: Date | null;
    email: string | null; name: string; mustChangePassword: boolean;
}): ResolvedAuthUser {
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
        mustChangePassword: user.mustChangePassword,
    };
}

/** Authorizes an Express request against allowed roles, enforcing elevation for ADMIN-only actions. */
export function authorizeRoles(
    user: ResolvedAuthUser | null | undefined,
    allowedRoles: readonly string[]
): { allowed: true; usedAdminElevation: boolean } | { allowed: false; code: "UNAUTHENTICATED" | "ADMIN_ELEVATION_REQUIRED" | "FORBIDDEN" } {
    if (!user) return { allowed: false, code: "UNAUTHENTICATED" };
    const normalized = allowedRoles.map((r) => r.toUpperCase() as AppRole);
    const adminOnly = normalized.length === 1 && normalized[0] === "ADMIN";
    if (adminOnly) {
        if (user.activeRole === "ADMIN") return { allowed: true, usedAdminElevation: user.isDualDoctorAdmin && user.isAdminElevated };
        return { allowed: false, code: user.isDualDoctorAdmin ? "ADMIN_ELEVATION_REQUIRED" : "FORBIDDEN" };
    }
    if (normalized.includes(user.activeRole)) {
        const usedAdmin = user.isDualDoctorAdmin && user.isAdminElevated && normalized.includes("ADMIN");
        return { allowed: true, usedAdminElevation: usedAdmin };
    }
    return { allowed: false, code: "FORBIDDEN" };
}

export async function extendAdminElevationIfActive(userId: string): Promise<void> {
    await prisma.user.updateMany({
        where: { id: userId, adminElevatedUntil: { gt: new Date() } },
        data: { adminElevatedUntil: new Date(Date.now() + ELEVATION_TTL_MS) },
    });
}

export async function clearAdminElevation(userId: string): Promise<void> {
    await prisma.user.updateMany({ where: { id: userId }, data: { adminElevatedUntil: null } });
}

export const buildInitialRoles = (role: AppRole): AppRole[] => [role];
export function syncRolesOnRoleChange(existingRoles: readonly string[] | null | undefined, nextRole: AppRole): AppRole[] {
    const current = Array.isArray(existingRoles) ? existingRoles : [];
    return current.includes("DOCTOR") && nextRole === "ADMIN" ? ["DOCTOR", "ADMIN"] : [nextRole];
}
export const prismaUsersWithRole = (role: AppRole) => ({
    OR: [{ roles: { has: role } }, { AND: [{ roles: { isEmpty: true } }, { role }] }],
});
export const prismaUsersWithAnyRole = (roles: readonly AppRole[]) => ({ OR: roles.map((r) => prismaUsersWithRole(r)) });
