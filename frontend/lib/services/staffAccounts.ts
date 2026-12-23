import crypto from "node:crypto";
import prisma from "@/lib/prisma";
import { logFrontendAudit } from "@/lib/audit";
import { buildPasswordInviteEmail, sendEmailNotification } from "@/lib/services/notificationTransports";

function createOneTimeInviteToken() {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    const resetTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    return { rawToken, hashedToken, resetTokenExpiry };
}

export async function listStaffAccounts() {
    return prisma.user.findMany({
        where: { role: { in: ["ADMIN", "STAFF"] } },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            deletedAt: true,
            mustChangePassword: true,
            createdAt: true,
        },
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    });
}

export async function createStaffAccount(
    input: { name: string; email: string; phone?: string | null },
    actorUserId: string,
    appUrl?: string
) {
    const email = input.email.toLowerCase().trim();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) throw new Error("An account with this email already exists.");

    const normalizedPhone = input.phone?.trim() || null;
    if (normalizedPhone) {
        const phoneExists = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
        if (phoneExists) throw new Error("An account with this phone number already exists.");
    }

    const { rawToken, hashedToken, resetTokenExpiry } = createOneTimeInviteToken();

    // Always STAFF — single clinic administrator policy
    const created = await prisma.user.create({
        data: {
            name: input.name.trim(),
            email,
            phone: normalizedPhone,
            role: "STAFF",
            password: null,
            mustChangePassword: false,
            resetToken: hashedToken,
            resetTokenExpiry,
            isActive: true,
        },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            deletedAt: true,
            mustChangePassword: true,
            createdAt: true,
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        role: "ADMIN",
        action: "CREATE_STAFF",
        entity: "User",
        entityId: created.id,
        newValue: { name: created.name, email: created.email, role: "STAFF", setupMode: "invite_24h" },
        details: { role: "STAFF", setupMode: "invite_24h" },
    });

    const settings = await prisma.systemSettings.findUnique({
        where: { id: "settings" },
        select: { clinicName: true },
    });
    const clinicName = settings?.clinicName || "Elite Dental Centre";
    const baseUrl = (appUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
    const inviteLink = `${baseUrl}/setup-password?token=${rawToken}`;

    const mail = buildPasswordInviteEmail({
        clinicName,
        recipientName: created.name,
        roleLabel: "Staff / Receptionist",
        inviteLink,
        isReset: false,
    });
    const emailRes = await sendEmailNotification({
        clinicName,
        to: email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
    });

    return {
        staff: created,
        inviteLink,
        emailSent: emailRes.status === "SENT",
        emailError: emailRes.errorMessage || null,
    };
}

export async function updateStaffAccount(
    targetId: string,
    input: { name?: string; email?: string; phone?: string | null; isActive?: boolean },
    actorUserId: string
) {
    const target = await prisma.user.findUnique({
        where: { id: targetId },
        select: { id: true, role: true, isActive: true, name: true, email: true },
    });
    if (!target) return { ok: false as const, status: 404, error: "Staff account not found." };

    const nextActive = input.isActive !== undefined ? input.isActive : target.isActive;
    const losingAdminCapacity = target.role === "ADMIN" && target.isActive && !nextActive;

    if (losingAdminCapacity) {
        const activeAdmins = await prisma.user.count({
            where: { role: "ADMIN", isActive: true, deletedAt: null },
        });
        if (activeAdmins <= 1) {
            return {
                ok: false as const,
                status: 409,
                error: "Cannot deactivate the last active clinic administrator.",
            };
        }
    }

    const deactivating = input.isActive === false;
    const reactivating = input.isActive === true;

    const updated = await prisma.user.update({
        where: { id: targetId },
        data: {
            ...(input.name !== undefined ? { name: input.name.trim() } : {}),
            ...(input.email !== undefined ? { email: input.email.toLowerCase().trim() } : {}),
            ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
            ...(deactivating ? { isActive: false, deletedAt: new Date(), tokenVersion: { increment: 1 } } : {}),
            ...(reactivating ? { isActive: true, deletedAt: null } : {}),
        },
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            deletedAt: true,
            mustChangePassword: true,
            createdAt: true,
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        role: "ADMIN",
        action: deactivating ? "DEACTIVATE_STAFF" : reactivating ? "REACTIVATE_STAFF" : "UPDATE_STAFF",
        entity: "User",
        entityId: targetId,
        oldValue: { role: target.role, isActive: target.isActive, name: target.name, email: target.email },
        newValue: { role: updated.role, isActive: updated.isActive, name: updated.name, email: updated.email },
        details: { role: updated.role, isActive: updated.isActive },
    });

    return { ok: true as const, staff: updated };
}

export async function resetStaffPasswordByAdmin(
    targetId: string,
    actorUserId: string,
    appUrl?: string
) {
    const target = await prisma.user.findFirst({
        where: { id: targetId, role: { in: ["ADMIN", "STAFF"] } },
        select: { id: true, name: true, email: true, role: true },
    });
    if (!target) throw new Error("Staff account not found.");
    if (!target.email) throw new Error("This account has no email address on record.");

    const { rawToken, hashedToken, resetTokenExpiry } = createOneTimeInviteToken();

    await prisma.user.update({
        where: { id: targetId },
        data: {
            resetToken: hashedToken,
            resetTokenExpiry,
            tokenVersion: { increment: 1 },
        },
    });

    await logFrontendAudit({
        userId: actorUserId,
        role: "ADMIN",
        action: "RESET_STAFF_PASSWORD",
        entity: "User",
        entityId: targetId,
        details: { resetMode: "invite_24h" },
    });

    const settings = await prisma.systemSettings.findUnique({
        where: { id: "settings" },
        select: { clinicName: true },
    });
    const clinicName = settings?.clinicName || "Elite Dental Centre";
    const baseUrl = (appUrl || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
    const inviteLink = `${baseUrl}/setup-password?token=${rawToken}`;

    const mail = buildPasswordInviteEmail({
        clinicName,
        recipientName: target.name,
        roleLabel: target.role === "ADMIN" ? "Clinic Admin" : "Staff / Receptionist",
        inviteLink,
        isReset: true,
    });
    const emailRes = await sendEmailNotification({
        clinicName,
        to: target.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
    });

    return {
        staffName: target.name,
        email: target.email,
        inviteLink,
        emailSent: emailRes.status === "SENT",
        emailError: emailRes.errorMessage || null,
        isReset: true,
    };
}
