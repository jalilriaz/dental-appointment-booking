"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkDoctorAvailability = checkDoctorAvailability;
const prisma_1 = __importDefault(require("./prisma"));
const timezone_1 = require("./timezone");
async function checkDoctorAvailability(dateStr, doctorId) {
    const doctor = doctorId
        ? await prisma_1.default.doctor.findUnique({ where: { id: doctorId } })
        : await prisma_1.default.doctor.findFirst({ orderBy: [{ isLead: "desc" }, { createdAt: "asc" }] });
    if (!doctor || !doctor.isActive) {
        return {
            available: false,
            reason: "The attending doctor is currently unavailable for appointments.",
        };
    }
    if (doctor.unavailableFrom && doctor.unavailableTo) {
        const { startOfDay, endOfDay } = (0, timezone_1.getKarachiDayBoundaries)(dateStr);
        if (doctor.unavailableFrom <= endOfDay && doctor.unavailableTo >= startOfDay) {
            return {
                available: false,
                reason: doctor.unavailableReason || "Doctor is on scheduled leave on this date.",
            };
        }
    }
    return { available: true };
}
//# sourceMappingURL=doctorAvailability.js.map