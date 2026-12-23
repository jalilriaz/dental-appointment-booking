import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { buildPasswordInviteEmail, sendEmailNotification } from "@/lib/services/notificationTransports";

const createDoctorSchema = z.object({
    name: z.string().trim().min(2, "Doctor name must be at least 2 characters.").max(120),
    email: z.string().trim().email("Valid email is required.").max(150),
    phone: z.string().trim().max(40).optional().nullable(),
    role: z.string().trim().min(2).max(120).default("Dental Surgeon"),
    pmdcReg: z.string().trim().min(2, "PMDC registration is required.").max(60),
    qualifications: z.string().trim().max(200).default("BDS"),
    experience: z.string().trim().max(100).default("Qualified Practitioner"),
    specialty: z.string().trim().max(250).default("General Dentistry"),
    operatory: z.string().trim().max(100).default("Main Operatory"),
    consultationFee: z.coerce.number().int().min(0).default(2000),
    image: z.string().trim().max(500).optional().nullable(),
    workingDays: z.string().trim().min(3).default("Monday,Tuesday,Wednesday,Thursday,Friday,Saturday"),
    workStart: z.string().regex(/^\d{2}:\d{2}$/, "Invalid workStart (HH:MM)").default("12:00"),
    workEnd: z.string().regex(/^\d{2}:\d{2}$/, "Invalid workEnd (HH:MM)").default("20:00"),
    breakStart: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable().or(z.literal("")),
    breakEnd: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable().or(z.literal("")),
    assignedServiceIds: z.array(z.string()).default([]),
    isLead: z.boolean().optional().default(false),
});

function getIp(req: Request): string | null {
    return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

// Required role: ADMIN (returns 403 for STAFF, DOCTOR, PATIENT)
export async function GET() {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const now = new Date();
    const [doctors, treatments, upcomingCounts] = await Promise.all([
        prisma.doctor.findMany({
            orderBy: [{ isActive: "desc" }, { isLead: "desc" }, { createdAt: "asc" }],
            include: {
                user: { select: { id: true, email: true, phone: true, isActive: true, mustChangePassword: true } },
                assignedServices: { select: { treatmentId: true } },
                _count: { select: { appointments: true, primaryPatients: true } },
            },
        }),
        prisma.treatment.findMany({
            where: { deletedAt: null, isActive: true },
            select: { id: true, name: true, category: true, durationMin: true, price: true },
            orderBy: { name: "asc" },
        }),
        prisma.appointment.groupBy({
            by: ["doctorId"],
            where: {
                doctorId: { not: null },
                startTime: { gt: now },
                status: { in: ["SCHEDULED", "RESCHEDULED", "ARRIVED"] },
            },
            _count: { _all: true },
        }),
    ]);

    const upcomingMap = new Map<string, number>();
    for (const row of upcomingCounts) {
        if (row.doctorId) upcomingMap.set(row.doctorId, row._count._all);
    }

    const formatted = doctors.map((d) => ({
        ...d,
        assignedServiceIds: d.assignedServices.map((s) => s.treatmentId),
        upcomingAppointmentsCount: upcomingMap.get(d.id) ?? 0,
    }));

    return NextResponse.json({ doctors: formatted, treatments });
}

// Required role: ADMIN
export async function POST(req: Request) {
    const auth = await requireActionRole(["ADMIN"]);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    try {
        const body = await req.json();
        const parsed = createDoctorSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message || "Invalid doctor data." },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const normalizedEmail = data.email.toLowerCase();
        const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
        if (existingUser) {
            return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
        }

        const normalizedPhone = data.phone?.trim() || null;
        if (normalizedPhone) {
            const existingPhone = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
            if (existingPhone) {
                return NextResponse.json({ error: "An account with this phone number already exists." }, { status: 409 });
            }
        }

        const rawToken = crypto.randomBytes(32).toString("hex");
        const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");
        const resetTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h expiry

        const scheduleLabel = `${data.workingDays.split(",").slice(0, 2).join("–")} (${data.workStart}–${data.workEnd})`;

        const created = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    name: data.name,
                    email: normalizedEmail,
                    phone: normalizedPhone,
                    role: "DOCTOR",
                    password: null,
                    mustChangePassword: false,
                    resetToken: hashedToken,
                    resetTokenExpiry,
                    isActive: true,
                },
            });

            const doctor = await tx.doctor.create({
                data: {
                    user: { connect: { id: user.id } },
                    name: data.name,
                    role: data.role,
                    pmdcReg: data.pmdcReg,
                    qualifications: data.qualifications,
                    experience: data.experience,
                    specialty: data.specialty,
                    operatory: data.operatory,
                    schedule: scheduleLabel,
                    consultationFee: data.consultationFee,
                    image: data.image || "/dr_sheriyaar.webp",
                    isLead: data.isLead,
                    isActive: true,
                    workingDays: data.workingDays,
                    workStart: data.workStart,
                    workEnd: data.workEnd,
                    breakStart: data.breakStart || null,
                    breakEnd: data.breakEnd || null,
                    ...(data.assignedServiceIds.length > 0
                        ? {
                              assignedServices: {
                                  create: data.assignedServiceIds.map((treatmentId) => ({ treatmentId })),
                              },
                          }
                        : {}),
                },
                include: {
                    user: { select: { id: true, email: true, phone: true, isActive: true, mustChangePassword: true } },
                    assignedServices: { select: { treatmentId: true } },
                },
            });

            return doctor;
        });

        await logFrontendAudit({
            userId: auth.user.id,
            role: auth.user.role,
            action: "CREATE_DOCTOR",
            entity: "Doctor",
            entityId: created.id,
            newValue: {
                name: created.name,
                email: normalizedEmail,
                pmdcReg: created.pmdcReg,
                specialty: created.specialty,
                workingDays: created.workingDays,
                workStart: created.workStart,
                workEnd: created.workEnd,
                assignedServiceIds: data.assignedServiceIds,
                setupMode: "invite",
            },
            ip: getIp(req),
        });

        const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.headers.get("origin") || "http://localhost:3000").replace(/\/+$/, "");
        const inviteLink = `${appUrl}/setup-password?token=${rawToken}`;

        const mail = buildPasswordInviteEmail({
            clinicName: "Elite Dental Centre",
            recipientName: created.name,
            roleLabel: "Doctor",
            inviteLink,
            isReset: false,
        });
        const emailRes = await sendEmailNotification({
            clinicName: "Elite Dental Centre",
            to: normalizedEmail,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
        });

        return NextResponse.json(
            {
                doctor: {
                    ...created,
                    assignedServiceIds: created.assignedServices.map((s) => s.treatmentId),
                    upcomingAppointmentsCount: 0,
                },
                inviteLink,
                emailSent: emailRes.status === "SENT",
                emailError: emailRes.errorMessage || null,
            },
            { status: 201 }
        );
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to create doctor.";
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
