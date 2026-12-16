import prisma from "./prisma";
import { getKarachiDayBoundaries } from "./timezone";

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function isDoctorWorkingOnDate(workingDays: string | null | undefined, dateStr: string): boolean {
    if (!workingDays) return true;
    const allowed = workingDays.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);
    if (allowed.length === 0) return true;
    const targetDate = new Date(`${dateStr}T12:00:00+05:00`);
    const dayName = DAY_NAMES[targetDate.getUTCDay()];
    return allowed.includes(dayName);
}

export function isDoctorOnLeave(
    doctor: { unavailableFrom: Date | null; unavailableTo: Date | null },
    dateStr: string
): boolean {
    if (!doctor.unavailableFrom || !doctor.unavailableTo) return false;
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(dateStr);
    return doctor.unavailableFrom <= endOfDay && doctor.unavailableTo >= startOfDay;
}

export async function getEligibleDoctorsForBooking(treatmentId?: string | null, doctorId?: string | null) {
    if (doctorId && doctorId !== "any") {
        const doc = await prisma.doctor.findUnique({
            where: { id: doctorId },
            include: { assignedServices: { select: { treatmentId: true } } },
        });
        return doc && doc.isActive ? [doc] : [];
    }

    const activeDoctors = await prisma.doctor.findMany({
        where: { isActive: true },
        include: { assignedServices: { select: { treatmentId: true } } },
        orderBy: [{ isLead: "desc" }, { createdAt: "asc" }],
    });

    if (!treatmentId) return activeDoctors;

    const matching = activeDoctors.filter(
        (d) => d.assignedServices.length === 0 || d.assignedServices.some((s) => s.treatmentId === treatmentId)
    );
    return matching.length > 0 ? matching : activeDoctors;
}

export async function checkDoctorAvailability(
    dateStr: string,
    doctorId?: string | null
): Promise<{ available: boolean; reason?: string }> {
    if (!doctorId || doctorId === "any") {
        const activeDoctors = await prisma.doctor.findMany({
            where: { isActive: true },
            orderBy: [{ isLead: "desc" }, { createdAt: "asc" }],
        });
        if (activeDoctors.length === 0) {
            return { available: false, reason: "No active doctors are currently available." };
        }
        const anyFree = activeDoctors.some(
            (doc) => isDoctorWorkingOnDate(doc.workingDays, dateStr) && !isDoctorOnLeave(doc, dateStr)
        );
        if (!anyFree) {
            return { available: false, reason: "All doctors are unavailable or on leave on this date." };
        }
        return { available: true };
    }

    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
    if (!doctor || !doctor.isActive) {
        return {
            available: false,
            reason: "The selected doctor is currently unavailable for appointments.",
        };
    }

    if (!isDoctorWorkingOnDate(doctor.workingDays, dateStr)) {
        return {
            available: false,
            reason: `${doctor.name} does not work on this day of the week.`,
        };
    }

    if (isDoctorOnLeave(doctor, dateStr)) {
        return {
            available: false,
            reason: doctor.unavailableReason || `${doctor.name} is on scheduled leave on this date.`,
        };
    }

    return { available: true };
}
