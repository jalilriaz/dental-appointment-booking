"use server";

import prisma from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireActionRole } from "@/lib/auth/permissions";
import { logFrontendAudit } from "@/lib/audit";
import { paymentMethodEnum } from "@/lib/validations/billing";
import { assertDayNotClosed } from "@/lib/services/closingLock";
import { getKarachiDateKey } from "@/lib/format";
import { getKarachiBoundsForDateKey } from "@/lib/karachi-date";
import { calculatePlanFinancialState } from "@/lib/services/moneyMath";
import { assertWithinStaffDiscountCap, lockPatientMoney, MoneyRuleError } from "@/lib/services/moneyGuards";
import type { PaymentMethodValue } from "@/lib/constants/payment-methods";

export interface CheckoutOptions {
    appointmentId: string;
    amountCollected: number;
    notes?: string;
    billedPrice?: number;
    discount?: number;
    paymentMethod?: PaymentMethodValue;
    discountPercent?: number;
    checkedOutByDoctorId?: string;
    packageCost?: number;
    totalSessions?: number;
    nextSessionDate?: string;
    nextSessionTime?: string;
    nextSessionLabel?: string;
    nextSessionFee?: number;
    caseOutcome?: "ONGOING" | "COMPLETED";
}

const checkoutSchema = z.object({
    appointmentId: z.string().min(1, "Appointment ID is required"),
    amountCollected: z.number().int("Amount must be in whole rupees").min(0, "Amount cannot be negative"),
    notes: z.string().optional(),
    billedPrice: z.number().min(0, "Billed price cannot be negative").optional(),
    discount: z.number().min(0, "Discount cannot be negative").optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    checkedOutByDoctorId: z.string().optional(),
    paymentMethod: paymentMethodEnum.optional().default("CASH"),
    packageCost: z.number().min(0).optional(),
    totalSessions: z.number().int().min(1).optional(),
    nextSessionDate: z.string().optional(),
    nextSessionTime: z.string().optional(),
    nextSessionLabel: z.string().optional(),
    nextSessionFee: z.number().min(0).optional(),
    caseOutcome: z.enum(["ONGOING", "COMPLETED"]).optional(),
});

export async function checkoutAppointment(
    appointmentIdOrOptions: string | CheckoutOptions,
    amountCollectedArg?: number,
    notesArg?: string,
    billedPriceArg?: number,
    discountArg?: number,
    extraOptions?: Partial<CheckoutOptions>
) {
    try {
        const auth = await requireActionRole(["ADMIN", "STAFF"]);
        if (!auth.ok) {
            return { success: false, error: auth.error };
        }

        // Normalize input whether passed as object or positional arguments
        let rawInput: CheckoutOptions;
        if (typeof appointmentIdOrOptions === "object") {
            rawInput = appointmentIdOrOptions;
        } else {
            rawInput = {
                appointmentId: appointmentIdOrOptions,
                amountCollected: amountCollectedArg ?? 0,
                notes: notesArg,
                billedPrice: billedPriceArg,
                discount: discountArg,
                discountPercent: extraOptions?.discountPercent,
                checkedOutByDoctorId: extraOptions?.checkedOutByDoctorId,
                paymentMethod: extraOptions?.paymentMethod || "CASH",
                packageCost: extraOptions?.packageCost,
                totalSessions: extraOptions?.totalSessions,
                nextSessionDate: extraOptions?.nextSessionDate,
                nextSessionTime: extraOptions?.nextSessionTime,
                nextSessionLabel: extraOptions?.nextSessionLabel,
                nextSessionFee: extraOptions?.nextSessionFee,
                caseOutcome: extraOptions?.caseOutcome,
            };
        }

        // Strict validation using Zod
        const validationResult = checkoutSchema.safeParse(rawInput);
        if (!validationResult.success) {
            return {
                success: false,
                error: "Invalid input data",
                details: validationResult.error.flatten().fieldErrors
            };
        }

        const validData = validationResult.data;

        // 1. Fetch appointment
        const appointment = await prisma.appointment.findUnique({
            where: { id: validData.appointmentId },
            include: { treatment: true, patientTreatment: true, patient: true },
        });

        if (!appointment) {
            return { success: false, error: "Appointment not found" };
        }

        let checkedOutDoctor: { id: string; name: string } | null = null;
        if (validData.checkedOutByDoctorId) {
            checkedOutDoctor = await prisma.doctor.findUnique({
                where: { id: validData.checkedOutByDoctorId },
                select: { id: true, name: true },
            });
            if (!checkedOutDoctor) {
                return { success: false, error: "Selected doctor not found" };
            }
        }

        // Prevent checkout of future-dated appointments (Asia/Karachi timezone)
        const todayKey = getKarachiDateKey(new Date());
        const { endUtc: todayEnd } = getKarachiBoundsForDateKey(todayKey);
        if (appointment.startTime > todayEnd) {
            return {
                success: false,
                error: "Cannot check out a future appointment. Please book a new appointment for today instead."
            };
        }

        // Check daily closing lock BEFORE any DB mutations
        if (validData.amountCollected > 0) {
            await assertDayNotClosed(new Date());
        }

        // Run all billing & clinical status writes atomically inside a transaction
        const { patientTreatmentId } = await prisma.$transaction(async (tx) => {
            // 1a. Lock this patient's money and re-read, so a double submit sees the first one's result
            await lockPatientMoney(tx, appointment.patientId);
            const fresh = await tx.appointment.findUniqueOrThrow({
                where: { id: validData.appointmentId },
                include: { treatment: true, patientTreatment: true, patient: true, payments: true },
            });
            Object.assign(appointment, fresh);

            if (fresh.status === "CANCELLED") {
                throw new MoneyRuleError("This visit was cancelled and cannot be checked out.");
            }
            const paidOnVisit = fresh.payments.reduce((sum, p) => sum + (p.type === "REFUND" ? -p.amount : p.amount), 0);
            if (fresh.checkoutTime && (paidOnVisit > 0 || validData.amountCollected === 0)) {
                throw new MoneyRuleError("This visit is already checked out. Record further payments on the patient's treatment plan.", 409);
            }

            const isFollowUp = Boolean(fresh.patientTreatmentId && (fresh.sessionNumber ?? 1) > 1);
            if (!isFollowUp) {
                const booked = fresh.price > 0 ? fresh.price : fresh.treatment.price;
                // Once checked out, measure from catalogue price so a second pass cannot stack another discount
                const listPrice = fresh.checkoutTime ? Math.max(booked, fresh.treatment.price) : booked;
                const approvedDiscount = fresh.checkoutTime ? listPrice - (booked - (fresh.discount || 0)) : fresh.discount || 0;
                // The visit price and a package cost can each become the amount owed, so both must pass
                const totals = [(validData.billedPrice ?? booked) - (validData.discount ?? fresh.discount ?? 0)];
                if (!fresh.patientTreatmentId && validData.packageCost !== undefined) totals.push(validData.packageCost);
                await assertWithinStaffDiscountCap(tx, { role: auth.user.role, listPrice, agreedTotal: Math.min(...totals), approvedDiscount });
            }

            // 1b. Update Appointment Price if provided (keep follow-up visits on an already-linked plan at price = 0 so package cost isn't duplicated)
            const isLinkedFollowUp = Boolean(appointment.patientTreatmentId && (appointment.sessionNumber ?? 1) > 1);
            if (!isLinkedFollowUp && validData.billedPrice !== undefined && validData.billedPrice !== null) {
                await tx.appointment.update({
                    where: { id: validData.appointmentId },
                    data: {
                        price: validData.billedPrice,
                        discount: validData.discount ?? 0,
                    },
                });
                appointment.price = validData.billedPrice;
            } else if (isLinkedFollowUp && appointment.price > 0) {
                await tx.appointment.update({
                    where: { id: validData.appointmentId },
                    data: { price: 0 },
                });
                appointment.price = 0;
            } else if (validData.discount !== undefined) {
                await tx.appointment.update({
                    where: { id: validData.appointmentId },
                    data: { discount: validData.discount },
                });
            }

            // 2. Resolve or Create Open-Ended Treatment Episode (PatientTreatment)
            let resolvedPtId = appointment.patientTreatmentId;
            const hasNextSessionScheduled = Boolean(validData.nextSessionDate && validData.nextSessionTime);
            const explicitlyCompleted = validData.caseOutcome === "COMPLETED" && !hasNextSessionScheduled;
            const isOngoingEpisode =
                !explicitlyCompleted &&
                (validData.caseOutcome === "ONGOING" ||
                    appointment.patientTreatment?.clinicalStatus === "IN_PROGRESS" ||
                    hasNextSessionScheduled ||
                    appointment.treatment.isMultiSession ||
                    Boolean(validData.totalSessions && validData.totalSessions > 1));

            if (!resolvedPtId) {
                const existingPT = await tx.patientTreatment.findFirst({
                    where: {
                        patientId: appointment.patientId,
                        treatmentId: appointment.treatmentId,
                        clinicalStatus: "IN_PROGRESS",
                    },
                });

                if (existingPT) {
                    resolvedPtId = existingPT.id;
                    const existingApptsCount = await tx.appointment.count({
                        where: {
                            patientTreatmentId: existingPT.id,
                            status: { notIn: ["CANCELLED", "Not_Visited"] },
                        },
                    });
                    const sessionNum = appointment.sessionNumber || existingApptsCount + 1;
                    await tx.appointment.update({
                        where: { id: validData.appointmentId },
                        data: {
                            patientTreatmentId: existingPT.id,
                            sessionNumber: sessionNum,
                            price: sessionNum > 1 ? 0 : appointment.price,
                            sessionLabel:
                                !appointment.sessionLabel || appointment.sessionLabel === "Single Visit"
                                    ? `Visit #${sessionNum}`
                                    : appointment.sessionLabel,
                        },
                    });
                } else {
                    const totalCost =
                        validData.packageCost ??
                        Math.max(0, (appointment.price || appointment.treatment.price) - (validData.discount ?? appointment.discount ?? 0));
                    const totalSessions = isOngoingEpisode ? Math.max(1, validData.totalSessions || 1) : 1;

                    const newPT = await tx.patientTreatment.create({
                        data: {
                            patientId: appointment.patientId,
                            treatmentId: appointment.treatmentId,
                            totalCost,
                            totalSessions,
                            clinicalStatus: isOngoingEpisode ? "IN_PROGRESS" : "COMPLETED",
                            financialStatus: "UNPAID",
                            status: isOngoingEpisode ? "ONGOING" : "COMPLETED",
                            startDate: appointment.startTime,
                        },
                    });
                    resolvedPtId = newPT.id;

                    await tx.appointment.update({
                        where: { id: validData.appointmentId },
                        data: {
                            patientTreatmentId: newPT.id,
                            sessionNumber: 1,
                            sessionLabel: isOngoingEpisode ? "Visit #1" : "Single Visit",
                        },
                    });
                }
            } else if (isOngoingEpisode && (!appointment.sessionLabel || appointment.sessionLabel === "Single Visit")) {
                const visitNum = appointment.sessionNumber || 1;
                await tx.appointment.update({
                    where: { id: validData.appointmentId },
                    data: {
                        sessionNumber: visitNum,
                        sessionLabel: `Visit #${visitNum}`,
                    },
                });
            }

            // 3. Create Payment Record (only if collected > 0)
            if (validData.amountCollected > 0 && resolvedPtId) {
                const plan = await tx.patientTreatment.findUniqueOrThrow({
                    where: { id: resolvedPtId },
                    select: { totalCost: true, payments: { select: { amount: true, type: true } } },
                });
                const { remainingBalance } = calculatePlanFinancialState(
                    plan.totalCost,
                    plan.payments.map((p) => ({ amount: p.amount, type: p.type as "PAYMENT" | "REFUND" }))
                );
                if (validData.amountCollected > remainingBalance) {
                    throw new MoneyRuleError(`Only Rs. ${remainingBalance.toLocaleString("en-PK")} is still due. Lower the amount collected.`);
                }

                await tx.payment.create({
                    data: {
                        amount: validData.amountCollected,
                        date: new Date(),
                        method: validData.paymentMethod,
                        notes: validData.notes,
                        appointmentId: validData.appointmentId,
                        patientTreatmentId: resolvedPtId,
                        recordedById: auth.user.id,
                    },
                });
            }

            // 4. Update Appointment Status to COMPLETED
            await tx.appointment.update({
                where: { id: validData.appointmentId },
                data: {
                    status: "COMPLETED",
                    amountPaid: (appointment.amountPaid || 0) + validData.amountCollected,
                    checkoutTime: new Date(),
                    checkedOutByDoctorId: checkedOutDoctor?.id ?? null,
                    doctorId: appointment.doctorId ?? checkedOutDoctor?.id ?? null,
                },
            });

            // 5. Update Treatment Plan Financial & Clinical Status
            if (resolvedPtId) {
                const pt = await tx.patientTreatment.findUnique({
                    where: { id: resolvedPtId },
                    include: {
                        payments: true,
                        appointments: {
                            where: { status: { notIn: ["CANCELLED", "Not_Visited"] } },
                        },
                    },
                });

                if (pt) {
                    const fin = calculatePlanFinancialState(
                        pt.totalCost,
                        pt.payments.map((p) => ({ amount: p.amount, type: p.type as "PAYMENT" | "REFUND" }))
                    );
                    const totalPaid = fin.netPaid;
                    const financialStatus = fin.financialStatus;

                    const hasMultipleActiveVisits = pt.appointments.length > 1;
                    const keepOngoing =
                        !explicitlyCompleted &&
                        (isOngoingEpisode || pt.clinicalStatus === "IN_PROGRESS" || hasMultipleActiveVisits);
                    const clinicalStatus = keepOngoing ? "IN_PROGRESS" : "COMPLETED";
                    const legacyStatus =
                        totalPaid >= pt.totalCost ? "FULLY_PAID" : keepOngoing ? "ONGOING" : "COMPLETED";

                    await tx.patientTreatment.update({
                        where: { id: pt.id },
                        data: {
                            totalSessions: Math.max(pt.totalSessions, pt.appointments.length, 1),
                            financialStatus: financialStatus as any,
                            clinicalStatus: clinicalStatus as any,
                            status: legacyStatus as any,
                        },
                    });
                }
            }

            return { patientTreatmentId: resolvedPtId };
        });

        // 6. Schedule Next Session if date & time provided
        let nextAppointment = null;
        let nextSessionError: string | null = null;
        if (validData.nextSessionDate && validData.nextSessionTime) {
            const nextSessionNumber = (appointment.sessionNumber ?? 1) + 1;
            const nextSessionLabel = validData.nextSessionLabel || `Visit #${nextSessionNumber}`;

            try {
                const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';
                const sessionToken = (await cookies()).get("session")?.value;
                const nextRes = await fetch(`${API_BASE_URL}/api/admin/walk-in`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(sessionToken ? { Cookie: `session=${sessionToken}` } : {}),
                    },
                    body: JSON.stringify({
                        patientId: appointment.patientId,
                        treatmentId: appointment.treatmentId,
                        date: validData.nextSessionDate,
                        time: validData.nextSessionTime,
                        patientTreatmentId: patientTreatmentId || undefined,
                        doctorId: validData.checkedOutByDoctorId || appointment.doctorId || undefined,
                        durationMin: Math.round((appointment.endTime.getTime() - appointment.startTime.getTime()) / 60000),
                        plannedFee: validData.nextSessionFee || undefined,
                        notes: validData.nextSessionFee
                            ? `${nextSessionLabel} (expected payment Rs. ${validData.nextSessionFee.toLocaleString("en-PK")})`
                            : nextSessionLabel,
                    }),
                });
                const nextData = await nextRes.json();
                if (nextRes.ok && nextData.appointment) {
                    nextAppointment = nextData.appointment;
                } else {
                    nextSessionError = nextData.error || 'Failed to allocate slot';
                    console.warn('[Billing] Next session booking failed:', nextSessionError);
                }
            } catch (err: any) {
                nextSessionError = err.message || 'Could not connect to booking server';
                console.warn('[Billing] Next session network error:', nextSessionError);
            }
        }

        // 7. Audit checkout & payment collection
        await logFrontendAudit({
            userId: auth.user.id,
            action: "CHECKOUT_PAYMENT",
            entity: "Appointment",
            entityId: appointment.id,
            details: {
                amountCollected: validData.amountCollected,
                billedPrice: validData.billedPrice ?? appointment.price,
                discount: validData.discount ?? appointment.discount,
                paymentMethod: validData.paymentMethod,
                checkedOutByDoctorId: checkedOutDoctor?.id ?? null,
                patientTreatmentId,
            },
        });

        // 9. Revalidate paths
        revalidatePath("/admin");
        revalidatePath("/admin/revenue");
        revalidatePath("/staff");
        revalidatePath("/admin/appointments");
        revalidatePath("/staff/appointments");
        revalidatePath(`/admin/patients/${appointment.patientId}`);
        revalidatePath(`/doctor/patients/${appointment.patientId}`);

        // Fetch latest treatment plan with complete payments ledger
        let updatedPlan = null;
        if (patientTreatmentId) {
            updatedPlan = await prisma.patientTreatment.findUnique({
                where: { id: patientTreatmentId },
                include: {
                    treatment: true,
                    patient: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            patientCode: true,
                            gender: true,
                            dateOfBirth: true,
                        },
                    },
                    payments: { orderBy: { date: "asc" } },
                },
            });
        }

        return {
            success: true,
            nextAppointment,
            patientTreatment: updatedPlan,
            message: nextAppointment
                ? "Visit checked out and next session booked!"
                : nextSessionError
                    ? `Visit checked out, but next session could not be scheduled: ${nextSessionError}`
                    : "Visit checked out successfully."
        };
    } catch (error) {
        console.error("Checkout Error:", error);
        const message = error instanceof Error && error.message ? error.message : "Failed to process checkout";
        return { success: false, error: message };
    }
}
