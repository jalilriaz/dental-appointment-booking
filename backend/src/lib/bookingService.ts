import prisma from "@/lib/prisma";
import { createCalendarEvent } from "@/lib/googleCalendar";
import { generatePatientCode } from "@/lib/patientCode";
import { normalizePhone } from "@/lib/phone";
import { generateRandomPatientPasswordHash } from "@/lib/security";
import { ALL_TREATMENTS } from "@/lib/treatmentsData";
import { sendAppointmentConfirmationEmail } from "@/lib/email";
import { dispatchN8nBookingWebhook } from "@/lib/n8n";
import { checkSlot, resolveDoctorId } from "@/lib/services/availability";
import { getBookableDoctors } from "@/lib/services/bookableDoctors";
import { formatTime, formatDate } from "@/lib/utils";
import { buildInitialRoles } from "@/lib/permissions";

const revalidatePath = (..._args: any[]) => {};

export interface CreateAppointmentInput {
    // Patient details
    patientId?: string;
    patientName?: string;
    phone?: string;
    age?: number | string;
    email?: string;
    dateOfBirth?: string | Date;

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
    actorId?: string;
    firstAvailable?: boolean;
}

export interface BookingResponse {
    success: boolean;
    message?: string;
    warning?: string;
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
            actorId,
            firstAvailable,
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

        const isPublicChannel = bookedBy === "WEBSITE" || bookedBy === "WHATSAPP_BOT";
        const visFilter = isPublicChannel
            ? { isActive: true, showOnWeb: true, deletedAt: null }
            : { isActive: true, deletedAt: null };
        let treatment = null;
        if (treatmentId) {
            treatment = await prisma.treatment.findFirst({ where: { id: treatmentId, ...visFilter } });
            if (!treatment) {
                const mock = ALL_TREATMENTS.find((t) => t.id === treatmentId);
                if (mock) {
                    treatment = await prisma.treatment.findFirst({
                        where: { name: { equals: mock.name, mode: "insensitive" }, ...visFilter },
                    });
                }
            }
        } else {
            treatment = await prisma.treatment.findFirst({
                where: { name: { contains: "Consultation", mode: "insensitive" }, ...visFilter },
            });
            if (!treatment) {
                treatment = await prisma.treatment.findFirst({ where: visFilter });
            }
        }
        if (!treatment) {
            throw new Error("TREATMENT_NOT_FOUND");
        }

        const duration = customDuration || treatment.durationMin || 30;
        const resolvedDoctorId = await resolveDoctorId(doctorId, {
            date,
            time,
            durationMin: duration,
            treatmentId: treatment.id,
            isPublicChannel,
            firstAvailable,
        });

        // 3. Execute atomic serialized transaction
        const txResult = await prisma.$transaction(async (tx) => {
            // Serialize concurrent slot booking requests per doctor + slot
            const lockKey = `slot_${resolvedDoctorId}_${date}_${time}`;
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}));`;

            // B. Validate slot against single availability engine & acquire atomic start/end times
            const slot = await checkSlot({
                date,
                time,
                durationMin: duration,
                doctorId: resolvedDoctorId,
                treatmentId: treatment.id,
                isPublicChannel,
                allowEndPastClosing: bookedBy === "WALK_IN" && !isPublicChannel,
                tx,
            });
            if (!slot.ok) {
                if (slot.status === 409) throw new Error("DOUBLE_BOOKING");
                const err: any = new Error("SLOT_UNAVAILABLE");
                err.reason = slot.reason;
                throw err;
            }
            const { startTime, endTime, closingWarning } = slot;

            // D. Resolve patient (existing ID or canonical phone lookup)
            let user = null;
            let canonicalPhone: string | null = null;
            let patientCode: number | null = null;

            if (inputPatientId) {
                user = await tx.user.findUnique({
                    where: { id: inputPatientId },
                });
                if (!user || user.deletedAt) throw new Error("PATIENT_NOT_FOUND");
                canonicalPhone = user.phone ? normalizePhone(user.phone) : null;
                patientCode = user.patientCode;
                if (!patientCode) {
                    patientCode = await generatePatientCode();
                    await tx.user.update({
                        where: { id: user.id },
                        data: { patientCode },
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

                const nameToUse = rawName || "Valued Patient";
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
                            roles: buildInitialRoles("PATIENT"),
                            password: initialPasswordHash,
                            patientCode,
                            dateOfBirth: dobToUse,
                        },
                    });
                } else {
                    const shouldUpdateName = Boolean(nameToUse && nameToUse !== "Valued Patient" && nameToUse !== user.name);
                    patientCode = user.patientCode || (await generatePatientCode());
                    user = await tx.user.update({
                        where: { id: user.id },
                        data: {
                            ...(shouldUpdateName ? { name: nameToUse } : {}),
                            patientCode,
                        },
                    });
                }
            }

            // E. Multi-Session Treatment Plan Linking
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
                }
            }

            let appointmentPrice = treatment.price;

            if (targetPtId) {
                const plan = await tx.patientTreatment.findUnique({
                    where: { id: targetPtId },
                    include: {
                        appointments: {
                            where: { status: { notIn: ["CANCELLED"] } },
                        },
                    },
                });

                if (plan) {
                    const activeSessionsCount = plan.appointments.length;
                    if (!assignedSessionNumber) {
                        assignedSessionNumber = activeSessionsCount + 1;
                    }
                    if (!assignedSessionLabel) {
                        assignedSessionLabel = `Session ${assignedSessionNumber} of ${plan.totalSessions}`;
                    }
                    appointmentPrice = 0;
                }
            }

            // F. Create Appointment Record
            const appointment = await tx.appointment.create({
                data: {
                    startTime,
                    endTime,
                    patientId: user.id,
                    treatmentId: treatment.id,
                    doctorId: slot.doctorId,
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

            if (closingWarning) {
                await tx.auditLog.create({
                    data: {
                        userId: actorId || null,
                        action: "WALK_IN_PAST_CLOSING",
                        entity: "Appointment",
                        entityId: appointment.id,
                        details: { warning: closingWarning, date, time, endTime: appointment.endTime.toISOString() },
                    },
                });
            }

            return {
                appointment,
                closingWarning,
                patientCode,
                targetPtId,
                assignedSessionNumber,
                assignedSessionLabel,
                user,
                startTime,
                endTime,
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
            user,
            startTime,
            endTime,
            canonicalPhone,
        } = txResult;

        (async () => {
            try {
                const summary = `${treatment.name} — ${user.name || patientName || guestName}${assignedSessionLabel ? ` (${assignedSessionLabel})` : ""}`;
                const description = `Patient: ${user.name || patientName || guestName}\nTreatment: ${treatment.name}\nDuration: ${duration} min${assignedSessionLabel ? `\nSession: ${assignedSessionLabel}` : ""}${age ? `\nAge: ${age}` : ""}`;

                const googleEventId = await createCalendarEvent({
                    summary,
                    description,
                    startTime,
                    endTime,
                    patientName: user.name || patientName || guestName || "Patient",
                    patientPhone: canonicalPhone || user.phone || undefined,
                    doctorId: appointment.doctorId,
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
                        treatment.name,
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
                const { isMultiDoctor } = await getBookableDoctors();
                const n8nResult = await dispatchN8nBookingWebhook({
                    phone: recipientPhone,
                    patientName: user.name || patientName || guestName || "Valued Patient",
                    treatmentName: treatment.name,
                    doctorName: isMultiDoctor ? (appointment.doctor?.name || undefined) : undefined,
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
            warning: txResult.closingWarning,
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
            String(error?.message || "").includes("Appointment_no_overlap_");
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
        if (error.message === "SLOT_UNAVAILABLE") {
            return {
                success: false,
                error: error.reason || "Selected slot is unavailable.",
                status: 400,
            };
        }
        if (error.message === "DOCTOR_SELECTION_REQUIRED") {
            return {
                success: false,
                error: "Please select a doctor or choose first available.",
                status: 400,
            };
        }
        if (error.message === "DOCTOR_UNAVAILABLE" || error.message === "NO_BOOKABLE_DOCTOR") {
            return {
                success: false,
                error: "The attending doctor is currently unavailable for appointments.",
                status: 400,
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

        console.error("[BookingService] createAppointment error:", error);
        return {
            success: false,
            error: error.message || "Failed to book appointment.",
            status: 500,
        };
    }
}
