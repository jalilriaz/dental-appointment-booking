export type AppRole = "ADMIN" | "DOCTOR" | "STAFF" | "PATIENT";
export const ELEVATION_TTL_MS = 15 * 60 * 1000;

export type PermissionAction =
    | "dashboard:admin" | "dashboard:doctor" | "dashboard:staff" | "revenue:read"
    | "settings:read" | "settings:write" | "staff:manage" | "services:manage"
    | "appointments:read" | "appointments:write" | "appointments:checkout"
    | "appointments:notes:read" | "appointments:notes:write" | "appointments:followup:write"
    | "patients:read" | "patients:write" | "patients:alerts:write"
    | "prescriptions:read" | "prescriptions:write"
    | "patient-files:read" | "patient-files:write" | "consents:read" | "consents:write"
    | "lab-orders:read" | "lab-orders:status" | "lab-orders:manage"
    | "plans:read" | "plans:write" | "before-after:publish";

const ADMIN_PERMS: ReadonlySet<PermissionAction> = new Set([
    "dashboard:admin", "dashboard:staff", "revenue:read", "settings:read", "settings:write",
    "staff:manage", "services:manage", "appointments:read", "appointments:write",
    "appointments:checkout", "appointments:notes:read", "patients:read", "patients:write",
    "patients:alerts:write", "prescriptions:read", "patient-files:read", "consents:read",
    "lab-orders:read", "lab-orders:manage", "plans:read", "before-after:publish",
]);
const DOCTOR_PERMS: ReadonlySet<PermissionAction> = new Set([
    "dashboard:doctor", "appointments:read", "appointments:write", "appointments:checkout",
    "appointments:notes:read", "appointments:notes:write", "appointments:followup:write",
    "patients:read", "patients:write", "patients:alerts:write",
    "prescriptions:read", "prescriptions:write", "patient-files:read", "patient-files:write",
    "consents:read", "consents:write", "lab-orders:read", "lab-orders:status", "plans:read", "plans:write",
]);
const STAFF_PERMS: ReadonlySet<PermissionAction> = new Set([
    "dashboard:staff", "appointments:read", "appointments:write", "appointments:checkout",
    "patients:read", "patients:write", "consents:read", "lab-orders:read", "lab-orders:status",
]);
const ROLE_PERMISSIONS: Record<AppRole, ReadonlySet<PermissionAction>> = {
    ADMIN: ADMIN_PERMS, DOCTOR: DOCTOR_PERMS, STAFF: STAFF_PERMS, PATIENT: new Set<PermissionAction>(),
};

export interface RoleSource {
    role: string;
    roles?: readonly string[] | null;
    activeRole?: string | null;
    adminElevatedUntil?: Date | string | null;
}

export interface VerifiedSessionUser {
    id: string; role: AppRole; roles: AppRole[]; activeRole: AppRole;
    isDualDoctorAdmin: boolean; isAdminElevated: boolean; adminElevatedUntil: string | null;
    requiresAdminElevation: boolean; landingPath: string; email: string | null; name: string;
    googleCalendarConnected?: boolean; mustChangePassword?: boolean;
}

/** Computes effectiveRoles from User.roles when non-empty, falling back to [User.role]. */
export function computeEffectiveRoles(role: string, roles?: readonly string[] | null): AppRole[] {
    if (Array.isArray(roles) && roles.length > 0) {
        return Array.from(new Set(roles.map((r) => r.toUpperCase() as AppRole)));
    }
    return [role.toUpperCase() as AppRole];
}

export const hasEffectiveRole = (source: RoleSource | null | undefined, target: AppRole): boolean =>
    Boolean(source && computeEffectiveRoles(source.role, source.roles).includes(target));

export function hasAnyEffectiveRole(source: RoleSource | null | undefined, allowed: readonly AppRole[]): boolean {
    if (!source) return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return allowed.some((r) => effective.includes(r));
}

export const isDualDoctorAdmin = (source: RoleSource | null | undefined) =>
    hasEffectiveRole(source, "DOCTOR") && hasEffectiveRole(source, "ADMIN");

export function isPatientOnly(source: RoleSource | null | undefined): boolean {
    if (!source) return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return effective.length === 1 && effective[0] === "PATIENT";
}

export function deriveActiveRole(
    effectiveRoles: readonly AppRole[],
    adminElevatedUntil: Date | string | null | undefined,
    now = new Date()
): { activeRole: AppRole; isAdminElevated: boolean; requiresAdminElevation: boolean } {
    const holdsDoctor = effectiveRoles.includes("DOCTOR");
    const holdsAdmin = effectiveRoles.includes("ADMIN");
    const expiry = adminElevatedUntil instanceof Date ? adminElevatedUntil : adminElevatedUntil ? new Date(adminElevatedUntil) : null;
    if (holdsDoctor && holdsAdmin) {
        const elevated = Boolean(expiry && expiry > now);
        return { activeRole: elevated ? "ADMIN" : "DOCTOR", isAdminElevated: elevated, requiresAdminElevation: !elevated };
    }
    if (holdsDoctor) return { activeRole: "DOCTOR", isAdminElevated: false, requiresAdminElevation: false };
    if (holdsAdmin) return { activeRole: "ADMIN", isAdminElevated: false, requiresAdminElevation: false };
    if (effectiveRoles.includes("STAFF")) return { activeRole: "STAFF", isAdminElevated: false, requiresAdminElevation: false };
    return { activeRole: "PATIENT", isAdminElevated: false, requiresAdminElevation: false };
}

export function getLandingPathForRoles(roles: readonly AppRole[]): string {
    if (roles.includes("DOCTOR")) return "/doctor";
    if (roles.includes("ADMIN")) return "/admin";
    if (roles.includes("STAFF")) return "/staff";
    return "/";
}

export const getLandingPathForUser = (source: RoleSource | null | undefined): string =>
    source ? getLandingPathForRoles(computeEffectiveRoles(source.role, source.roles)) : "/login";

export function can(roleOrUser: string | RoleSource | null | undefined, action: PermissionAction): boolean {
    if (!roleOrUser) return false;
    const rawRole = typeof roleOrUser === "string" ? roleOrUser : roleOrUser.activeRole || roleOrUser.role;
    return ROLE_PERMISSIONS[rawRole.toUpperCase() as AppRole]?.has(action) ?? false;
}

export function getWorkspaceBasePath(roleOrUser: string | RoleSource | null | undefined): "/doctor" | "/admin" | "/staff" {
    if (can(roleOrUser, "dashboard:admin")) return "/admin";
    if (can(roleOrUser, "dashboard:doctor")) return "/doctor";
    return "/staff";
}

export const isAdminWorkspaceRole = (r: string | RoleSource | null | undefined) => can(r, "dashboard:admin");
export const isDoctorWorkspaceRole = (r: string | RoleSource | null | undefined) => can(r, "dashboard:doctor");
export const isStaffWorkspaceRole = (r: string | RoleSource | null | undefined) =>
    can(r, "dashboard:staff") && !can(r, "dashboard:admin");
export const isPatientRole = (r: string | RoleSource | null | undefined) =>
    typeof r === "string" ? r.toUpperCase() === "PATIENT" : isPatientOnly(r);

export function authorizeRoles(
    user: Pick<VerifiedSessionUser, "activeRole" | "isDualDoctorAdmin" | "isAdminElevated"> | null | undefined,
    allowedRoles: readonly AppRole[]
): { allowed: true; usedAdminElevation: boolean } | { allowed: false; code: "UNAUTHENTICATED" | "ADMIN_ELEVATION_REQUIRED" | "FORBIDDEN" } {
    if (!user) return { allowed: false, code: "UNAUTHENTICATED" };
    const adminOnly = allowedRoles.length === 1 && allowedRoles[0] === "ADMIN";
    if (adminOnly) {
        if (user.activeRole === "ADMIN") return { allowed: true, usedAdminElevation: user.isDualDoctorAdmin && user.isAdminElevated };
        return { allowed: false, code: user.isDualDoctorAdmin ? "ADMIN_ELEVATION_REQUIRED" : "FORBIDDEN" };
    }
    if (allowedRoles.includes(user.activeRole)) {
        return { allowed: true, usedAdminElevation: user.isDualDoctorAdmin && user.isAdminElevated && allowedRoles.includes("ADMIN") };
    }
    return { allowed: false, code: "FORBIDDEN" };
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
