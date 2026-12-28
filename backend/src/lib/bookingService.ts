import prisma from "./prisma";
import { createCalendarEvent } from "./googleCalendar";
import { generatePatientCode } from "./patientCode";
import { normalizePhone } from "./phone";
import { isSundayInKarachi, parseKarachiDateTime } from "./timezone";
import { generateRandomPatientPasswordHash } from "./security";
import { ALL_TREATMENTS } from "./treatmentsData";
import { sendAppointmentConfirmationEmail } from "./email";
import { dispatchN8nBookingWebhook } from "./n8n";
import {
    checkDoctorAvailability,
    getEligibleDoctorsForBooking,
    isDoctorOnLeave,
    isDoctorWorkingOnDate,
} from "./doctorAvailability";
import {
    exceedsMaxBookingHorizon,
    isOverlappingBreak,
    violatesAdvanceNotice,
} from "./bookingRules";
import { formatTime, formatDate } from "./utils";

const revalidatePath = (..._args: any[]) => {};

export interface CreateAppointmentInput {
    // Patient details
    patientId?: string;
    patientName?: string;
    phone?: string;
    age?: number | string;
    email?: string;
    dateOfBirth?: string | Date;
    medicalAlerts?: string;

    // Guest booking details (for unauthenticated web bookings)
    guestName?: string;
    guestPhone?: string;
    guestEmail?: string;
    guestDob?: string | Date;

    // Booking details
    treatmentId: string;
    date: string; // "YYYY-MM-DD"
    time: string; // "HH:MM"
    durationMin?: number;
    bookedBy: "WEBSITE" | "WALK_IN" | "WHATSAPP_BOT" | "ADMIN" | "RECEPTIONIST" | "STAFF";
    notes?: string;
    doctorId?: string;
    isEmergency?: boolean;

    // Multi-session treatment plan linking
    patientTreatmentId?: string;
    skipActivePlan?: boolean;
    sessionNumber?: number;
    sessionLabel?: string;
    plannedFee?: number;
}

export interface BookingResponse {
    success: boolean;
    message?: string;
    appointment?: any;
    patientCode?: number | null;
    isMultiSession?: boolean;
    sessionNumber?: number | null;
    sessionLabel?: string | null;
    whatsappConfirmation?: {
        sent: boolean;
        error?: string;
    };
    error?: string;
    status?: number;
}

/**
 * Centralized, transactional booking engine for Elite Dental Centre.
 * Serializes and guarantees anti-double booking across WhatsApp Bot, Website, and Walk-in portals.
 */
export async function createAppointment(input: CreateAppointmentInput): Promise<BookingResponse> {
    try {
        const {
            patientId: inputPatientId,
            patientName,
            phone,
            age,
            email,
            dateOfBirth,
            medicalAlerts,
            guestName,
            guestPhone,
            guestEmail,
            guestDob,
            treatmentId,
            date,
            time,
            durationMin: customDuration,
            bookedBy,
            notes,
            doctorId,
            isEmergency,
            patientTreatmentId: explicitPtId,
            skipActivePlan,
            sessionNumber: explicitSessionNumber,
            sessionLabel: explicitSessionLabel,
            plannedFee,
        } = input;

        // 1. Validate required fields
        if (!date || !time) {
            return { success: false, error: "Date and time are required.", status: 400 };
        }

        const rawPhone = phone || guestPhone;
        const rawName = patientName || guestName;

        if (!inputPatientId && (!rawName || !rawPhone)) {
            return { success: false, error: "Patient name and phone number are required.", status: 400 };
        }

        // 2. Validate clinic closure on Sunday & doctor availability
        if (isSundayInKarachi(date)) {
            return {
                success: false,
                error: "The clinic is closed on Sundays. Please select a day from Monday to Saturday.",
                status: 400,
            };
        }

        const docCheck = await checkDoctorAvailability(date, doctorId);
        if (!docCheck.available) {
            return {
                success: false,
                error: docCheck.reason || "Doctor is currently unavailable.",
                status: 400,
            };
        }

        const rules = await prisma.systemSettings.findUnique({ where: { id: "settings" } }).catch(() => null);
        const isPublicChannel = bookedBy === "WEBSITE" || bookedBy === "WHATSAPP_BOT";
        if (exceedsMaxBookingHorizon(date, rules?.maxBookingDaysAhead ?? 60)) {
            return {
                success: false,
                error: `Bookings can only be scheduled up to ${rules?.maxBookingDaysAhead ?? 60} days in advance.`,
                status: 400,
            };
        }

        // 3. Execute atomic serialized transaction
        const txResult = await prisma.$transaction(async (tx) => {
            // A. Resolve treatment (enforce showOnWeb for website/WhatsApp channels; deletedAt: null everywhere)
            const isPublicChannel = bookedBy === "WEBSITE" || bookedBy === "WHATSAPP_BOT";
            const visFilter = isPublicChannel
                ? { isActive: true, showOnWeb: true, deletedAt: null }
                : { isActive: true, deletedAt: null };
            let treatment = null;
            if (treatmentId) {
                treatment = await tx.treatment.findFirst({
                    where: { id: treatmentId, ...visFilter },
                });
                if (!treatment) {
                    const mock = ALL_TREATMENTS.find((t) => t.id === treatmentId);
                    if (mock) {
                        treatment = await tx.treatment.findFirst({
                            where: { name: { equals: mock.name, mode: "insensitive" }, ...visFilter },
                        });
                    }
                }
            } else {
                treatment = await tx.treatment.findFirst({
                    where: { name: { contains: "Consultation", mode: "insensitive" }, ...visFilter },
                });
                if (!treatment) {
                    treatment = await tx.treatment.findFirst({ where: visFilter });
                }
            }
            if (!treatment) {
                throw new Error("TREATMENT_NOT_FOUND");
            }

            // B. Compute dynamic duration & time windows
            // Clinic default slot duration is 10 minutes (configurable in SystemSettings).
            // Custom durationMin (e.g., 30 min) overrides the default for Staff/Admin bookings.
            const defaultSlotDuration = rules?.slotDurationMin || 10;
            const duration =
                customDuration && Number.isFinite(customDuration) && customDuration >= 5 && customDuration <= 240
                    ? Math.round(customDuration)
                    : defaultSlotDuration;
            const startTime = parseKarachiDateTime(date, time);
            const endTime = new Date(startTime.getTime() + duration * 60000);
            const [hh, mm] = time.split(":").map(Number);
            const sMin = hh * 60 + mm;

            if (!isEmergency && isPublicChannel && violatesAdvanceNotice(startTime, new Date(), rules?.advanceNoticeMin ?? 0)) {
                throw new Error("ADVANCE_NOTICE");
            }

            // C. Resolve attending doctor & acquire per-doctor PostgreSQL advisory lock
            const candidates = await getEligibleDoctorsForBooking(treatment.id, doctorId);
            if (candidates.length === 0) {
                throw new Error("DOCTOR_UNAVAILABLE");
            }

            const bufferPadMs = !isEmergency ? (rules?.bufferMin ?? 0) * 60_000 : 0;
            let chosenDoctor: (typeof candidates)[0] | null = null;

            for (const candidate of candidates) {
                if (!isEmergency && (!isDoctorWorkingOnDate(candidate.workingDays, date) || isDoctorOnLeave(candidate, date))) {
                    continue;
                }

                if (!isEmergency) {
                    const [dwStartH, dwStartM] = (candidate.workStart || rules?.workDayStart || "12:00").split(":").map(Number);
                    const [dwEndH, dwEndM] = (candidate.workEnd || rules?.workDayEnd || "20:00").split(":").map(Number);
                    const docStartMin = dwStartH * 60 + dwStartM;
                    const docEndMin = dwEndH * 60 + dwEndM;
                    if (sMin < docStartMin || sMin + duration > docEndMin) {
                        continue;
                    }
                    const bStart = candidate.breakStart ?? rules?.breakStart;
                    const bEnd = candidate.breakEnd ?? rules?.breakEnd;
                    if (isOverlappingBreak(sMin, sMin + duration, bStart, bEnd)) {
                        if (doctorId && doctorId !== "any") throw new Error("BREAK_WINDOW");
                        continue;
                    }
                }

                const lockKey = `slot_${candidate.id}_${date}_${time}`;
                await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}));`;

                if (isEmergency) {
                    chosenDoctor = candidate;
                    break;
                }

                const conflict = await tx.appointment.findFirst({
                    where: {
                        doctorId: candidate.id,
                        status: { notIn: ["CANCELLED"] },
                        AND: [
                            { startTime: { lt: new Date(endTime.getTime() + bufferPadMs) } },
                            { endTime: { gt: new Date(startTime.getTime() - bufferPadMs) } },
                        ],
                    },
                });

                if (!conflict) {
                    chosenDoctor = candidate;
                    break;
                }
            }

            if (!chosenDoctor) {
                throw new Error("DOUBLE_BOOKING");
            }

            const targetDoctorId = chosenDoctor.id;

            // D. Resolve patient (existing ID or canonical phone lookup)
            let user = null;
            let canonicalPhone: string | null = null;
            let patientCode: number | null = null;
            const hasMedicalInput = medicalAlerts !== undefined;
            const cleanMedicalAlerts = typeof medicalAlerts === "string" ? medicalAlerts.trim().slice(0, 1000) : "";
            const isInternalBooker = bookedBy === "WALK_IN" || bookedBy === "ADMIN" || bookedBy === "STAFF" || bookedBy === "RECEPTIONIST";

            const mergeMedicalAlerts = (existing: string | null | undefined, incoming: string): string | null => {
                if (isInternalBooker) {
                    return incoming || null;
                }
                if (!incoming) return existing ?? null;
                if (!existing?.trim()) return incoming;
                const existingParts = existing.split(",").map((s) => s.trim()).filter(Boolean);
                const lowerSet = new Set(existingParts.map((s) => s.toLowerCase()));
                for (const part of incoming.split(",").map((s) => s.trim()).filter(Boolean)) {
                    if (!lowerSet.has(part.toLowerCase())) {
                        existingParts.push(part);
                        lowerSet.add(part.toLowerCase());
                    }
                }
                return existingParts.join(", ").slice(0, 1000);
            };

            if (inputPatientId) {
                user = await tx.user.findUnique({
                    where: { id: inputPatientId },
                });
                if (!user || user.deletedAt) throw new Error("PATIENT_NOT_FOUND");
                canonicalPhone = user.phone ? normalizePhone(user.phone) : null;
                patientCode = user.patientCode;
                const updateData: Record<string, any> = {};
                if (!patientCode) {
                    patientCode = await generatePatientCode();
                    updateData.patientCode = patientCode;
                }
                if (!user.primaryDoctorId && targetDoctorId) {
                    updateData.primaryDoctorId = targetDoctorId;
                }
                if (hasMedicalInput) {
                    updateData.medicalAlerts = mergeMedicalAlerts(user.medicalAlerts, cleanMedicalAlerts);
                }
                if (Object.keys(updateData).length > 0) {
                    user = await tx.user.update({
                        where: { id: user.id },
                        data: updateData,
                    });
                }
            } else {
                canonicalPhone = normalizePhone(rawPhone!);
                user = await tx.user.findFirst({
                    where: { phone: canonicalPhone },
                });
                if (user && user.deletedAt) {
                    throw new Error("PATIENT_ARCHIVED");
                }

                const nameToUse = rawName?.trim() || "Valued Patient";
                const emailToUse = email || guestEmail || undefined;
                const dobToUse = guestDob || dateOfBirth ? new Date((guestDob || dateOfBirth)!) : undefined;

                if (!user) {
                    patientCode = await generatePatientCode();
                    const initialPasswordHash = await generateRandomPatientPasswordHash();
                    user = await tx.user.create({
                        data: {
                            name: nameToUse,
                            phone: canonicalPhone,
                            email: emailToUse,
                            role: "PATIENT",
                            password: initialPasswordHash,
                            patientCode,
                            dateOfBirth: dobToUse,
                            primaryDoctorId: targetDoctorId,
                            ...(hasMedicalInput && cleanMedicalAlerts ? { medicalAlerts: cleanMedicalAlerts } : {}),
                        },
                    });
                } else if (
                    nameToUse !== "Valued Patient" &&
                    nameToUse.toLowerCase() !== user.name.trim().toLowerCase()
                ) {
                    // Same WhatsApp/contact phone booking for a different patient (e.g., family member)
                    const existingFamilyMember = await tx.user.findFirst({
                        where: {
                            deletedAt: null,
                            role: "PATIENT",
                            name: { equals: nameToUse, mode: "insensitive" },
                            OR: [
                                { phone: canonicalPhone },
                                { appointments: { some: { guestPhone: canonicalPhone } } },
                            ],
                        },
                    });

                    if (existingFamilyMember) {
                        patientCode = existingFamilyMember.patientCode || (await generatePatientCode());
                        user = await tx.user.update({
                            where: { id: existingFamilyMember.id },
                            data: {
                                ...(!existingFamilyMember.primaryDoctorId && targetDoctorId ? { primaryDoctorId: targetDoctorId } : {}),
                                ...(hasMedicalInput ? { medicalAlerts: mergeMedicalAlerts(existingFamilyMember.medicalAlerts, cleanMedicalAlerts) } : {}),
                                patientCode,
                            },
                        });
                    } else {
                        patientCode = await generatePatientCode();
                        const initialPasswordHash = await generateRandomPatientPasswordHash();
                        user = await tx.user.create({
                            data: {
                                name: nameToUse,
                                phone: null,
                                email: emailToUse,
                                role: "PATIENT",
                                password: initialPasswordHash,
                                patientCode,
                                dateOfBirth: dobToUse,
                                primaryDoctorId: targetDoctorId,
                                ...(hasMedicalInput && cleanMedicalAlerts ? { medicalAlerts: cleanMedicalAlerts } : {}),
                            },
                        });
                    }
                } else {
                    patientCode = user.patientCode || (await generatePatientCode());
                    user = await tx.user.update({
                        where: { id: user.id },
                        data: {
                            ...(!user.primaryDoctorId && targetDoctorId ? { primaryDoctorId: targetDoctorId } : {}),
                            ...(hasMedicalInput ? { medicalAlerts: mergeMedicalAlerts(user.medicalAlerts, cleanMedicalAlerts) } : {}),
                            patientCode,
                        },
                    });
                }
            }

            // E. Open-Ended Episode-of-Care (PatientTreatment) Auto-Linking (3A)
            let targetPtId = explicitPtId || null;
            let assignedSessionNumber: number | null = explicitSessionNumber || null;
            let assignedSessionLabel: string | null = explicitSessionLabel || null;

            if (!targetPtId && !skipActivePlan) {
                const activePlan = await tx.patientTreatment.findFirst({
                    where: {
                        patientId: user.id,
                        treatmentId: treatment.id,
                        clinicalStatus: "IN_PROGRESS",
                    },
                    orderBy: { startDate: "desc" },
                });

                if (activePlan) {
                    targetPtId = activePlan.id;
                } else {
                    // Check if patient already has an active unlinked first visit for this procedure
                    const existingUnlinkedVisit = await tx.appointment.findFirst({
                        where: {
                            patientId: user.id,
                            treatmentId: treatment.id,
                            patientTreatmentId: null,
                            status: {
                                in: treatment.isMultiSession
                                    ? ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS", "COMPLETED"]
                                    : ["SCHEDULED", "CONFIRMED", "RESCHEDULED", "ARRIVED", "IN_PROGRESS"],
                            },
                        },
                        orderBy: { startTime: "asc" },
                        include: { payments: { select: { id: true } } },
                    });

                    if (existingUnlinkedVisit) {
                        const baseTotalCost =
                            existingUnlinkedVisit.price > 0 ? existingUnlinkedVisit.price : treatment.price;
                        const paidOnFirst = existingUnlinkedVisit.amountPaid || 0;
                        const isFirstFullyPaid = paidOnFirst >= baseTotalCost && baseTotalCost > 0;
                        const financialStatus = isFirstFullyPaid
                            ? "FULLY_PAID"
                            : paidOnFirst > 0
                              ? "PARTIALLY_PAID"
                              : "UNPAID";

                        const promotedPlan = await tx.patientTreatment.create({
                            data: {
                                patientId: user.id,
                                treatmentId: treatment.id,
                                totalCost: baseTotalCost,
                                totalSessions: 2,
                                clinicalStatus: "IN_PROGRESS",
                                financialStatus,
                                status: isFirstFullyPaid ? "FULLY_PAID" : "ONGOING",
                                startDate: existingUnlinkedVisit.startTime,
                            },
                        });

                        const keepPriceOnFirst = existingUnlinkedVisit.payments.length > 0 || paidOnFirst > 0;
                        await tx.appointment.update({
                            where: { id: existingUnlinkedVisit.id },
                            data: {
                                patientTreatmentId: promotedPlan.id,
                                sessionNumber: 1,
                                sessionLabel: "Visit #1",
                                price: keepPriceOnFirst ? existingUnlinkedVisit.price : 0,
                            },
                        });

                        targetPtId = promotedPlan.id;
                    }
                }
            }

            let appointmentPrice = treatment.price;

            if (targetPtId) {
                const plan = await tx.patientTreatment.findUnique({
                    where: { id: targetPtId },
                    include: {
                        appointments: {
                            where: { status: { notIn: ["CANCELLED", "Not_Visited"] } },
                        },
                    },
                });

                if (plan) {
                    const activeSessionsCount = plan.appointments.length;
                    if (!assignedSessionNumber) {
                        assignedSessionNumber = activeSessionsCount + 1;
                    }
                    if (!assignedSessionLabel) {
                        assignedSessionLabel = `Visit #${assignedSessionNumber}`;
                    }
                    if (
                        assignedSessionNumber > plan.totalSessions ||
                        plan.clinicalStatus !== "IN_PROGRESS"
                    ) {
                        await tx.patientTreatment.update({
                            where: { id: plan.id },
                            data: {
                                totalSessions: Math.max(plan.totalSessions, assignedSessionNumber),
                                clinicalStatus: "IN_PROGRESS",
                                status: plan.financialStatus === "FULLY_PAID" ? "FULLY_PAID" : "ONGOING",
                            },
                        });
                    }
                    appointmentPrice = 0;
                }
            }

            // Target doctor already resolved in Step C above

            // F. Create Appointment Record
            const appointment = await tx.appointment.create({
                data: {
                    startTime,
                    endTime,
                    patientId: user.id,
                    treatmentId: treatment.id,
                    doctorId: targetDoctorId,
                    bookedBy: bookedBy as any,
                    isEmergency: Boolean(isEmergency),
                    status: "SCHEDULED",
                    price: appointmentPrice,
                    guestName: guestName || rawName || user.name,
                    guestPhone: guestPhone || canonicalPhone || user.phone,
                    guestEmail: guestEmail || email || user.email || null,
                    guestDob: guestDob || dateOfBirth ? new Date((guestDob || dateOfBirth)!) : null,
                    patientTreatmentId: targetPtId,
                    sessionNumber: assignedSessionNumber,
                    sessionLabel: assignedSessionLabel,
                    plannedFee: plannedFee || null,
                    notes: notes || (assignedSessionLabel ? `${assignedSessionLabel} — ${treatment.name}` : undefined),
                },
                include: {
                    treatment: true,
                    doctor: true,
                    patient: true,
                    patientTreatment: true,
                },
            });

            return {
                appointment,
                patientCode,
                targetPtId,
                assignedSessionNumber,
                assignedSessionLabel,
                treatment,
                user,
                startTime,
                endTime,
                duration,
                canonicalPhone,
            };
        });

        // 4. Background non-blocking tasks (Google Calendar & Email)
        const {
            appointment,
            patientCode,
            targetPtId,
            assignedSessionNumber,
            assignedSessionLabel,
            treatment,
            user,
            startTime,
            endTime,
            duration,
            canonicalPhone,
        } = txResult;

        (async () => {
            try {
                const doctorLabel = appointment.doctor?.name || "Attending Dentist";
                const summary = `${treatment.name} (${doctorLabel}) — ${user.name || patientName || guestName}${assignedSessionLabel ? ` (${assignedSessionLabel})` : ""}`;
                const description = `Patient: ${user.name || patientName || guestName}\nDoctor: ${doctorLabel}\nTreatment: ${treatment.name}\nDuration: ${duration} min${assignedSessionLabel ? `\nSession: ${assignedSessionLabel}` : ""}${age ? `\nAge: ${age}` : ""}`;

                const googleEventId = await createCalendarEvent({
                    summary,
                    description,
                    startTime,
                    endTime,
                    patientName: user.name || patientName || guestName || "Patient",
                    patientPhone: canonicalPhone || user.phone || undefined,
                });

                if (googleEventId) {
                    await prisma.appointment.update({
                        where: { id: appointment.id },
                        data: { googleEventId },
                    });
                }
            } catch (err) {
                console.error("[BookingService] Google Calendar sync non-fatal error:", err);
            }

            // Non-blocking confirmation email + NotificationLog
            try {
                const emailRecipient = user.email || guestEmail || email;
                const previewText = `${treatment.name} visit on ${formatDate(startTime)} at ${formatTime(startTime)}`.slice(0, 140);
                if (emailRecipient) {
                    const emailRes = await sendAppointmentConfirmationEmail(
                        emailRecipient,
                        user.name || patientName || guestName || "Patient",
                        `${treatment.name} with ${appointment.doctor?.name || "Attending Dentist"}`,
                        formatDate(startTime),
                        formatTime(startTime)
                    );
                    const skipped = (emailRes as any)?.messageId === "skipped-no-smtp";
                    await prisma.notificationLog.create({
                        data: {
                            patientId: user.id,
                            appointmentId: appointment.id,
                            channel: "EMAIL",
                            recipient: emailRecipient,
                            templateKey: "booking_confirmation",
                            messagePreview: previewText,
                            status: skipped ? "SKIPPED" : "SENT",
                            errorMessage: skipped ? "SMTP not configured" : null,
                            sentAt: skipped ? null : new Date(),
                        },
                    }).catch(() => {});
                }
            } catch (emailErr: any) {
                console.error("[BookingService] Email notification non-fatal error:", emailErr);
            }
        })();

        // Dispatch WhatsApp confirmation via n8n webhook and log in NotificationLog
        let whatsappConfirmation: { sent: boolean; error?: string } = {
            sent: false,
            error: "No phone number available for WhatsApp confirmation",
        };
        try {
            const recipientPhone = canonicalPhone || user.phone || guestPhone || phone;
            const previewText = `${treatment.name} visit on ${formatDate(startTime)} at ${formatTime(startTime)}`.slice(0, 140);
            if (recipientPhone) {
                const n8nResult = await dispatchN8nBookingWebhook({
                    phone: recipientPhone,
                    patientName: user.name || patientName || guestName || "Valued Patient",
                    treatmentName: treatment.name,
                    doctorName: appointment.doctor?.name || "Attending Dentist",
                    date: formatDate(startTime),
                    time: formatTime(startTime),
                    appointmentId: appointment.id,
                    patientCode,
                    bookedBy,
                    sessionLabel: assignedSessionLabel,
                    isMultiSession: Boolean(targetPtId),
                });
                whatsappConfirmation = {
                    sent: n8nResult.success,
                    error: n8nResult.error,
                };
                await prisma.notificationLog.create({
                    data: {
                        patientId: user.id,
                        appointmentId: appointment.id,
                        channel: "WHATSAPP",
                        recipient: recipientPhone,
                        templateKey: "booking_confirmation",
                        messagePreview: previewText,
                        status: n8nResult.success ? "SENT" : "FAILED",
                        errorMessage: n8nResult.error || null,
                        sentAt: n8nResult.success ? new Date() : null,
                    },
                }).catch(() => {});
            } else {
                await prisma.notificationLog.create({
                    data: {
                        patientId: user.id,
                        appointmentId: appointment.id,
                        channel: "WHATSAPP",
                        recipient: "missing",
                        templateKey: "booking_confirmation",
                        messagePreview: previewText,
                        status: "SKIPPED",
                        errorMessage: "No phone number on file",
                    },
                }).catch(() => {});
            }
        } catch (n8nErr: any) {
            console.error("[BookingService] n8n WhatsApp notification non-fatal error:", n8nErr);
            whatsappConfirmation = {
                sent: false,
                error: n8nErr?.message || "Failed to dispatch WhatsApp confirmation",
            };
        }

        // 5. Revalidate views
        revalidatePath("/admin");
        revalidatePath("/staff");
        revalidatePath("/admin/appointments");
        revalidatePath("/staff/appointments");

        return {
            success: true,
            message: "Appointment booked successfully.",
            appointment,
            patientCode,
            isMultiSession: Boolean(targetPtId),
            sessionNumber: assignedSessionNumber,
            sessionLabel: assignedSessionLabel,
            whatsappConfirmation,
        };
    } catch (error: any) {
        const isOverlapExclusion =
            error?.message === "DOUBLE_BOOKING" ||
            error?.code === "23P01" ||
            error?.meta?.code === "23P01" ||
            String(error?.message || "").includes("Appointment_no_overlap_active");
        if (isOverlapExclusion) {
            return {
                success: false,
                error: "This time slot is already booked. Please choose another time.",
                status: 409,
            };
        }
        if (error.message === "TREATMENT_NOT_FOUND") {
            return {
                success: false,
                error: "Treatment not found.",
                status: 404,
            };
        }
        if (error.message === "PATIENT_NOT_FOUND") {
            return {
                success: false,
                error: "Patient record not found.",
                status: 404,
            };
        }
        if (error.message === "PATIENT_ARCHIVED") {
            return {
                success: false,
                error: "This patient account is archived. Restore it in the Patients Directory before booking.",
                status: 409,
            };
        }
        if (error.message === "BREAK_WINDOW") {
            return {
                success: false,
                error: "This time falls during the clinic break window.",
                status: 400,
            };
        }
        if (error.message === "ADVANCE_NOTICE") {
            return {
                success: false,
                error: `Online bookings require at least ${error?.advanceNoticeMin || "configured"} advance notice.`,
                status: 400,
            };
        }
        if (error.message === "DOCTOR_UNAVAILABLE") {
            return {
                success: false,
                error: "No active doctor is available for the selected service.",
                status: 400,
            };
        }

        console.error("[BookingService] createAppointment error:", error);
        return {
            success: false,
            error: error.message || "Failed to book appointment.",
            status: 500,
        };
    }
}
