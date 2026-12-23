"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface LiveAppointmentsSyncProps {
    intervalMs?: number;
    paused?: boolean;
    notifyOnNew?: boolean;
}

/**
 * Zero-flicker live appointment sync.
 * Checks a lightweight DB aggregate version stamp every few seconds only when the tab is active,
 * pauses while any modal/dialog is open, stops permanently on 401/403, and only calls
 * router.refresh() when an appointment was actually created, modified, or removed.
 */
export default function LiveAppointmentsSync({
    intervalMs = 5000,
    paused = false,
    notifyOnNew = true,
}: LiveAppointmentsSyncProps) {
    const router = useRouter();
    const lastVersionRef = useRef<string | null>(null);
    const lastCountRef = useRef<number | null>(null);
    const pendingRefreshRef = useRef(false);
    const stoppedRef = useRef(false);
    const inFlightRef = useRef(false);

    useEffect(() => {
        if (paused) return;
        stoppedRef.current = false;

        const isDialogOpen = () =>
            typeof document !== "undefined" &&
            Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

        const checkVersion = async () => {
            if (stoppedRef.current || inFlightRef.current) return;
            if (typeof document !== "undefined" && document.visibilityState !== "visible") return;

            // If a previous change arrived while a dialog was open, flush once the dialog closes
            if (pendingRefreshRef.current && !isDialogOpen()) {
                pendingRefreshRef.current = false;
                router.refresh();
                return;
            }

            if (isDialogOpen()) return;

            inFlightRef.current = true;
            try {
                const res = await fetch("/api/live/appointments-version", {
                    cache: "no-store",
                    credentials: "include",
                });

                if (res.status === 401 || res.status === 403) {
                    stoppedRef.current = true;
                    return;
                }
                if (!res.ok) return;

                const data = (await res.json()) as { version?: string; count?: number };
                if (!data?.version) return;

                // Baseline on first response without triggering a refresh
                if (lastVersionRef.current === null) {
                    lastVersionRef.current = data.version;
                    lastCountRef.current = typeof data.count === "number" ? data.count : null;
                    return;
                }

                if (data.version !== lastVersionRef.current) {
                    const prevCount = lastCountRef.current;
                    const nextCount = typeof data.count === "number" ? data.count : prevCount;
                    lastVersionRef.current = data.version;
                    lastCountRef.current = nextCount;

                    if (isDialogOpen()) {
                        pendingRefreshRef.current = true;
                        return;
                    }

                    router.refresh();

                    if (
                        notifyOnNew &&
                        prevCount !== null &&
                        nextCount !== null &&
                        nextCount > prevCount
                    ) {
                        toast.info("New appointment received — schedule updated", {
                            id: "live-appt-sync",
                            duration: 3500,
                        });
                    }
                }
            } catch {
                // Silent on transient network blip; next interval will recover
            } finally {
                inFlightRef.current = false;
            }
        };

        // Baseline immediately, then check on interval and on tab focus
        void checkVersion();
        const timer = window.setInterval(() => {
            void checkVersion();
        }, intervalMs);

        const onVisibility = () => {
            if (document.visibilityState === "visible") {
                void checkVersion();
            }
        };
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [intervalMs, paused, notifyOnNew, router]);

    return null;
}
