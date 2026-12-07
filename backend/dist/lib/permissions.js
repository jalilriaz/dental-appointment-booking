"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.prismaUsersWithAnyRole = exports.prismaUsersWithRole = exports.buildInitialRoles = exports.isDualDoctorAdmin = exports.ELEVATION_TTL_MS = void 0;
exports.computeEffectiveRoles = computeEffectiveRoles;
exports.hasEffectiveRole = hasEffectiveRole;
exports.hasAnyEffectiveRole = hasAnyEffectiveRole;
exports.isPatientOnly = isPatientOnly;
exports.getLandingPathForRoles = getLandingPathForRoles;
exports.deriveActiveRole = deriveActiveRole;
exports.resolveSessionContext = resolveSessionContext;
exports.authorizeRoles = authorizeRoles;
exports.extendAdminElevationIfActive = extendAdminElevationIfActive;
exports.clearAdminElevation = clearAdminElevation;
exports.syncRolesOnRoleChange = syncRolesOnRoleChange;
const prisma_1 = __importDefault(require("@/lib/prisma"));
exports.ELEVATION_TTL_MS = 15 * 60 * 1000;
/** Computes effectiveRoles from User.roles when non-empty, falling back to [User.role]. */
function computeEffectiveRoles(role, roles) {
    if (Array.isArray(roles) && roles.length > 0) {
        return Array.from(new Set(roles.map((r) => r.toUpperCase())));
    }
    return [role.toUpperCase()];
}
function hasEffectiveRole(source, target) {
    return Boolean(source && computeEffectiveRoles(source.role, source.roles).includes(target));
}
function hasAnyEffectiveRole(source, allowed) {
    if (!source)
        return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return allowed.some((r) => effective.includes(r));
}
const isDualDoctorAdmin = (source) => hasEffectiveRole(source, "DOCTOR") && hasEffectiveRole(source, "ADMIN");
exports.isDualDoctorAdmin = isDualDoctorAdmin;
function isPatientOnly(source) {
    if (!source)
        return false;
    const effective = computeEffectiveRoles(source.role, source.roles);
    return effective.length === 1 && effective[0] === "PATIENT";
}
function getLandingPathForRoles(roles) {
    if (roles.includes("DOCTOR"))
        return "/doctor";
    if (roles.includes("ADMIN"))
        return "/admin";
    if (roles.includes("STAFF"))
        return "/staff";
    return "/";
}
function deriveActiveRole(effectiveRoles, adminElevatedUntil, now = new Date()) {
    const holdsDoctor = effectiveRoles.includes("DOCTOR");
    const holdsAdmin = effectiveRoles.includes("ADMIN");
    if (holdsDoctor && holdsAdmin) {
        const elevated = Boolean(adminElevatedUntil && adminElevatedUntil > now);
        return { activeRole: elevated ? "ADMIN" : "DOCTOR", isAdminElevated: elevated, requiresAdminElevation: !elevated };
    }
    if (holdsDoctor)
        return { activeRole: "DOCTOR", isAdminElevated: false, requiresAdminElevation: false };
    if (holdsAdmin)
        return { activeRole: "ADMIN", isAdminElevated: false, requiresAdminElevation: false };
    if (effectiveRoles.includes("STAFF"))
        return { activeRole: "STAFF", isAdminElevated: false, requiresAdminElevation: false };
    return { activeRole: "PATIENT", isAdminElevated: false, requiresAdminElevation: false };
}
function resolveSessionContext(user) {
    const effectiveRoles = computeEffectiveRoles(user.role, user.roles);
    const { activeRole, isAdminElevated, requiresAdminElevation } = deriveActiveRole(effectiveRoles, user.adminElevatedUntil);
    return {
        id: user.id,
        role: user.role,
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
function authorizeRoles(user, allowedRoles) {
    if (!user)
        return { allowed: false, code: "UNAUTHENTICATED" };
    const normalized = allowedRoles.map((r) => r.toUpperCase());
    const adminOnly = normalized.length === 1 && normalized[0] === "ADMIN";
    if (adminOnly) {
        if (user.activeRole === "ADMIN")
            return { allowed: true, usedAdminElevation: user.isDualDoctorAdmin && user.isAdminElevated };
        return { allowed: false, code: user.isDualDoctorAdmin ? "ADMIN_ELEVATION_REQUIRED" : "FORBIDDEN" };
    }
    if (normalized.includes(user.activeRole)) {
        return { allowed: true, usedAdminElevation: user.isDualDoctorAdmin && user.isAdminElevated && normalized.includes("ADMIN") };
    }
    if (user.activeRole === "DOCTOR" && normalized.includes("ADMIN"))
        return { allowed: true, usedAdminElevation: false };
    return { allowed: false, code: "FORBIDDEN" };
}
async function extendAdminElevationIfActive(userId) {
    await prisma_1.default.user.updateMany({
        where: { id: userId, adminElevatedUntil: { gt: new Date() } },
        data: { adminElevatedUntil: new Date(Date.now() + exports.ELEVATION_TTL_MS) },
    });
}
async function clearAdminElevation(userId) {
    await prisma_1.default.user.updateMany({ where: { id: userId }, data: { adminElevatedUntil: null } });
}
const buildInitialRoles = (role) => [role];
exports.buildInitialRoles = buildInitialRoles;
function syncRolesOnRoleChange(existingRoles, nextRole) {
    const current = Array.isArray(existingRoles) ? existingRoles : [];
    return current.includes("DOCTOR") && nextRole === "ADMIN" ? ["DOCTOR", "ADMIN"] : [nextRole];
}
const prismaUsersWithRole = (role) => ({
    OR: [{ roles: { has: role } }, { AND: [{ roles: { isEmpty: true } }, { role }] }],
});
exports.prismaUsersWithRole = prismaUsersWithRole;
const prismaUsersWithAnyRole = (roles) => ({ OR: roles.map((r) => (0, exports.prismaUsersWithRole)(r)) });
exports.prismaUsersWithAnyRole = prismaUsersWithAnyRole;
//# sourceMappingURL=permissions.js.map