"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { changeAppointmentStatusAction } from "@/app/actions/appointments";
import { checkoutAppointment } from "@/app/actions/billing";
import type { CheckoutAppointment } from "@/components/shared/CheckoutDialog";
import type { Appointment } from "@/lib/types";
import type { DashboardQueueAppointment } from "./types";

export function useDashboardActions() {
    const router = useRouter();
    const [busyId, setBusyId] = useState<string | null>(null);
    const [submittingCheckout, setSubmittingCheckout] = useState(false);
    // A ref as well as state: a second tap can arrive before the buttons re-render disabled
    const checkoutInFlight = useRef(false);
    const [checkoutApt, setCheckoutApt] = useState<CheckoutAppointment | null>(null);
    const [checkoutAmount, setCheckoutAmount] = useState("");
    const [rescheduleApt, setRescheduleApt] = useState<Appointment | null>(null);
    const [cancelTarget, setCancelTarget] = useState<DashboardQueueAppointment | null>(null);

    const handleStatusChange = async (aptId: string, nextStatus: string) => {
        try {
            setBusyId(aptId);
            const res = await changeAppointmentStatusAction(aptId, nextStatus);
            if (!res.success) {
                toast.error("Status update failed", { description: res.error });
                return;
            }
            if (res.waitlistMatches && res.waitlistMatches > 0) {
                toast.info("Appointment cancelled — waitlist match found", {
                    description: `${res.waitlistMatches} waitlisted patient(s) match this date. Notify them from Waitlist.`,
                });
            } else {
                toast.success("Appointment status updated");
            }
            router.refresh();
        } catch {
            toast.error("Failed to update appointment status");
        } finally {
            setBusyId(null);
            setCancelTarget(null);
        }
    };

    const openCheckout = (apt: DashboardQueueAppointment) => {
        setCheckoutAmount(String(apt.price ?? apt.treatment.price ?? 0));
        setCheckoutApt({
            id: apt.id,
            patient: apt.patient,
            doctor: apt.doctor,
            treatment: apt.treatment,
            price: apt.price ?? apt.treatment.price,
            discount: apt.discount ?? 0,
            plannedFee: apt.plannedFee,
            patientTreatment: apt.patientTreatment,
        });
    };

    const confirmCheckout = async (
        amountPaid: number,
        billedPrice: number,
        discount: number,
        options?: Record<string, unknown>
    ) => {
        if (!checkoutApt?.id || checkoutInFlight.current) return;
        checkoutInFlight.current = true;
        setSubmittingCheckout(true);
        try {
            const result = await checkoutAppointment({
                appointmentId: checkoutApt.id,
                amountCollected: amountPaid,
                billedPrice,
                discount,
                ...(options as object),
            });
            if (!result.success) {
                toast.error("Checkout failed", { description: result.error });
                return;
            }
            toast.success("Visit checked out", { description: result.message });
            setCheckoutApt(null);
            router.refresh();
        } finally {
            checkoutInFlight.current = false;
            setSubmittingCheckout(false);
        }
    };

    const openReschedule = (apt: DashboardQueueAppointment) => {
        setRescheduleApt({
            id: apt.id,
            startTime: apt.startTime,
            endTime: apt.endTime,
            status: apt.status,
            patient: apt.patient,
            treatment: apt.treatment,
        });
    };

    return {
        busyId,
        submittingCheckout,
        checkoutApt,
        setCheckoutApt,
        checkoutAmount,
        setCheckoutAmount,
        rescheduleApt,
        setRescheduleApt,
        cancelTarget,
        setCancelTarget,
        handleStatusChange,
        openCheckout,
        confirmCheckout,
        openReschedule,
    };
}
