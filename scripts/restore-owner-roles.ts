/**
 * Emergency CLI recovery script: restores the clinic owner's dual roles ([DOCTOR, ADMIN]),
 * ensures role='ADMIN', active flags, and links the lead Doctor record (doc-sheriyaar) to User.id.
 *
 * Usage:
 *   cd backend && npx tsx ../scripts/restore-owner-roles.ts [ownerEmail]
 */
import "dotenv/config";
import prisma from "../backend/src/lib/prisma";

async function main() {
    const emailArg = process.argv[2]?.trim().toLowerCase();
    const owner = emailArg
        ? await prisma.user.findUnique({ where: { email: emailArg } })
        : await prisma.user.findFirst({
              where: { role: "ADMIN", deletedAt: null },
              orderBy: { createdAt: "asc" },
          });

    if (!owner) {
        console.error("ERROR: Owner user not found.");
        process.exit(1);
    }

    const updatedUser = await prisma.user.update({
        where: { id: owner.id },
        data: {
            role: "ADMIN",
            roles: ["DOCTOR", "ADMIN"],
            adminElevatedUntil: null,
            isActive: true,
            deletedAt: null,
        },
        select: { id: true, email: true, name: true, role: true, roles: true, isActive: true },
    });

    const leadDoctor =
        (await prisma.doctor.findUnique({ where: { id: "doc-sheriyaar" } })) ||
        (await prisma.doctor.findFirst({ orderBy: [{ isLead: "desc" }, { createdAt: "asc" }] }));

    if (!leadDoctor) {
        console.error("ERROR: Lead doctor record not found.");
        process.exit(1);
    }

    const updatedDoctor = await prisma.doctor.update({
        where: { id: leadDoctor.id },
        data: { userId: updatedUser.id, isActive: true, acceptingBookings: true },
        select: { id: true, name: true, userId: true, isActive: true, acceptingBookings: true },
    });

    await prisma.auditLog.create({
        data: {
            userId: updatedUser.id,
            action: "CLI_RESTORE_OWNER_ROLES",
            entity: "User",
            entityId: updatedUser.id,
            details: { roles: updatedUser.roles, doctorId: updatedDoctor.id },
        },
    });

    console.log("RESTORED_OWNER:", JSON.stringify({ user: updatedUser, doctor: updatedDoctor }));
}

main()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
