"use server";

import { safeMessage } from "@/lib/safeError";
import prisma from "@/lib/prisma";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { generatePatientCode } from "@/lib/patientCode";
import { normalizePhone, isValidPakistaniPhone } from "@/lib/phone";
import { generateRandomPatientPasswordHash } from "@/lib/security";
import { revalidatePath } from "next/cache";

export interface RegisterPatientInput {
    name: string;
    phone: string;
    email?: string;
    gender?: string;
    dateOfBirth?: string;
    medicalAlerts?: string;
    address?: string;
}

export async function registerNewPatient(input: RegisterPatientInput) {
    try {
        const auth = await requireActionRole(["ADMIN", "STAFF"]);
        if (!auth.ok) {
            return { success: false, error: auth.error };
        }

        const name = input.name?.trim();
        if (!name || name.length < 2) {
            return { success: false, error: "Patient name is required (at least 2 characters)." };
        }

        const rawPhone = input.phone?.trim();
        if (!rawPhone) {
            return { success: false, error: "Mobile phone number is required." };
        }

        const canonicalPhone = normalizePhone(rawPhone);
        if (!isValidPakistaniPhone(canonicalPhone)) {
            return {
                success: false,
                error: "Please enter a valid Pakistani mobile number (e.g. 0300 1234567 or +923001234567).",
            };
        }

        // Check if phone already registered
        // A family may share a number; the same name on it is the same person
        const onNumber = await prisma.user.findMany({
            where: { role: "PATIENT", phone: canonicalPhone },
            orderBy: { deletedAt: { sort: "asc", nulls: "first" } },
        });
        const existingByPhone = onNumber.find((u) => u.name.trim().toLowerCase() === name.toLowerCase());

        if (existingByPhone) {
            if (existingByPhone.deletedAt) {
                return {
                    success: false,
                    code: "ARCHIVED_PATIENT_MATCH" as const,
                    archivedPatient: {
                        id: existingByPhone.id,
                        name: existingByPhone.name,
                        phone: existingByPhone.phone,
                        patientCode: existingByPhone.patientCode,
                    },
                    error: `This phone belongs to an archived patient (${existingByPhone.name}${existingByPhone.patientCode ? ` · MRN #${existingByPhone.patientCode}` : ""}). You can restore their record instead.`,
                };
            }
            return {
                success: false,
                error: `A patient is already registered with this phone number (${existingByPhone.name || "Existing Patient"}${existingByPhone.patientCode ? ` · MRN #${existingByPhone.patientCode}` : ""}).`,
            };
        }

        // Check email uniqueness if provided
        const cleanEmail = input.email?.trim().toLowerCase() || null;
        if (cleanEmail) {
            const existingByEmail = await prisma.user.findUnique({
                where: { email: cleanEmail },
            });
            if (existingByEmail) {
                return {
                    success: false,
                    error: `A user is already registered with email address (${cleanEmail}).`,
                };
            }
        }

        const patientCode = await generatePatientCode();
        const initialPasswordHash = await generateRandomPatientPasswordHash();

        let parsedDob: Date | undefined = undefined;
        if (input.dateOfBirth) {
            const d = new Date(input.dateOfBirth);
            if (!isNaN(d.getTime())) {
                parsedDob = d;
            }
        }

        const newPatient = await prisma.user.create({
            data: {
                name,
                phone: canonicalPhone,
                email: cleanEmail,
                role: "PATIENT",
                patientCode,
                password: initialPasswordHash,
                gender: input.gender?.trim() || null,
                dateOfBirth: parsedDob,
                medicalAlerts: input.medicalAlerts?.trim() || null,
                address: input.address?.trim() || null,
            },
        });

        await logFrontendAudit({
            userId: auth.user.id,
            action: "CREATE_PATIENT",
            entity: "User",
            entityId: newPatient.id,
            details: { patientCode: newPatient.patientCode },
        });

        revalidatePath("/admin/patients");
        revalidatePath("/staff/patients");

        return {
            success: true,
            sharedPhoneWith: onNumber.filter((u) => !u.deletedAt).map((u) => u.name),
            patient: {
                id: newPatient.id,
                name: newPatient.name,
                patientCode: newPatient.patientCode,
                phone: newPatient.phone,
                email: newPatient.email,
                gender: newPatient.gender,
                dateOfBirth: newPatient.dateOfBirth?.toISOString() || null,
                medicalAlerts: newPatient.medicalAlerts,
                address: newPatient.address,
                createdAt: newPatient.createdAt.toISOString(),
                appointmentCount: 0,
                lastAppointment: null,
                activePlan: null,
            },
        };
    } catch (error: any) {
        console.error("Failed to register patient:", error);
        return {
            success: false,
            error: safeMessage(error, "Failed to register new patient. Please check database connectivity."),
        };
    }
}

