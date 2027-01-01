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

// Every approved leave request blocks its own dates, alongside the range set in Settings
const withApprovedLeave = {
    leaveRequests: { where: { status: "APPROVED" as const }, select: { startDate: true, endDate: true } },
};

export function isDoctorOnLeave(
    doctor: {
        unavailableFrom: Date | null;
        unavailableTo: Date | null;
        leaveRequests?: { startDate: Date; endDate: Date }[];
    },
    dateStr: string
): boolean {
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(dateStr);
    const covers = (from: Date, to: Date) => from <= endOfDay && to >= startOfDay;
    if (doctor.unavailableFrom && doctor.unavailableTo && covers(doctor.unavailableFrom, doctor.unavailableTo)) {
        return true;
    }
    return (doctor.leaveRequests || []).some((leave) => covers(leave.startDate, leave.endDate));
}

export async function getEligibleDoctorsForBooking(treatmentId?: string | null, doctorId?: string | null) {
    if (doctorId && doctorId !== "any") {
        const doc = await prisma.doctor.findUnique({
            where: { id: doctorId },
            include: { assignedServices: { select: { treatmentId: true } }, ...withApprovedLeave },
        });
        return doc && doc.isActive ? [doc] : [];
    }

    const activeDoctors = await prisma.doctor.findMany({
        where: { isActive: true },
        include: { assignedServices: { select: { treatmentId: true } }, ...withApprovedLeave },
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
    // Holidays close the clinic for everyone, so booking and rescheduling check them too
    const { startOfDay, endOfDay } = getKarachiDayBoundaries(dateStr);
    const holiday = await prisma.clinicHoliday.findFirst({
        where: { isActive: true, startDate: { lte: endOfDay }, endDate: { gte: startOfDay } },
    });
    if (holiday) {
        return { available: false, reason: `The clinic is closed for ${holiday.title}` };
    }

    if (!doctorId || doctorId === "any") {
        const activeDoctors = await prisma.doctor.findMany({
            where: { isActive: true },
            include: withApprovedLeave,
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

    const doctor = await prisma.doctor.findUnique({ where: { id: doctorId }, include: withApprovedLeave });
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
