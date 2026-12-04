import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { PrismaClient } from "../backend/src/generated/client";

const ROOT = path.resolve(__dirname, "..");
const BACKEND = process.env.TEST_BACKEND_URL || "http://localhost:4001";
const envPath = fs.existsSync(path.join(ROOT, "backend/.env")) ? path.join(ROOT, "backend/.env") : path.join(process.env.HOME || "", "elitedental-dev-env/backend.env");
const backEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath, "utf8")) : {};
const JWT_SECRET = process.env.JWT_SECRET_KEY || backEnv.JWT_SECRET_KEY || backEnv.JWT_SECRET || "";
const TEST_DB_URL = process.env.DATABASE_URL || (backEnv.DATABASE_URL || "").replace(/\/elitedental(\?|$)/, "/elitedental_phase6_test$1");
const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

const fmtDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
function nextWeekday(targetDay: number, minOffset = 14): string {
    const d = new Date(Date.now() + minOffset * 86400000);
    while (d.getDay() !== targetDay) d.setDate(d.getDate() + 1);
    return fmtDate(d);
}
async function reqJson(url: string, opts: RequestInit = {}) {
    const res = await fetch(url, opts);
    return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function main() {
    const owner = await prisma.user.findFirstOrThrow({ where: { email: { in: ["elitedental@centre.com", "admin@elitedental.com"] } } });
    const staff = await prisma.user.findFirstOrThrow({ where: { roles: { has: "STAFF" }, isActive: true, deletedAt: null } });
    const staffTok = jwt.sign({ id: staff.id, email: staff.email, role: staff.role, roles: staff.roles, tokenVersion: staff.tokenVersion }, JWT_SECRET, { expiresIn: "1h" });
    const staffH = { "Content-Type": "application/json", Authorization: `Bearer ${staffTok}` };
    const doc = await prisma.doctor.findFirstOrThrow({ where: { isActive: true, acceptingBookings: true }, orderBy: { isLead: "desc" } });
    const tr45 = await prisma.treatment.findFirstOrThrow({ where: { name: { contains: "Basic Scaling", mode: "insensitive" }, deletedAt: null } });
    const tr30 = await prisma.treatment.findFirstOrThrow({ where: { deletedAt: null }, orderBy: { durationMin: "asc" } });
    const origSettings = await prisma.systemSettings.findUniqueOrThrow({ where: { id: "settings" } });
    const day = nextWeekday(2, 18);

    const pat = await prisma.user.create({
        data: { name: "Secret Patient Name", email: `s15_${Date.now()}@test.local`, phone: `+92304${Math.floor(1000000 + Math.random() * 8999999)}`, passwordHash: owner.passwordHash, role: "PATIENT", roles: ["PATIENT"] },
    });

    try {
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { slotDurationMin: 15, slotPackingEnabled: true, breakStart: "15:00", breakEnd: "15:30", bufferMin: 0 } });
        const occ = await prisma.appointment.create({
            data: { patientId: pat.id, doctorId: doc.id, treatmentId: tr45.id, startTime: new Date(`${day}T19:00:00+05:00`), endTime: new Date(`${day}T19:45:00+05:00`), status: "SCHEDULED" },
        });

        const staff45 = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${tr45.id}`, { headers: staffH });
        const pub45 = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${tr45.id}`);
        const s1815 = staff45.data.slots.find((s: any) => s.value === "18:15");
        const s1830 = staff45.data.slots.find((s: any) => s.value === "18:30");
        const s1930 = staff45.data.slots.find((s: any) => s.value === "19:30");
        const sBrk = staff45.data.slots.find((s: any) => s.value === "15:00");
        const pubBooked = pub45.data.slots.find((s: any) => !s.available);
        const pubHasSecret = JSON.stringify(pub45.data).includes("Secret Patient Name");

        await prisma.systemSettings.update({ where: { id: "settings" }, data: { bufferMin: 15 } });
        const bufRes = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${tr45.id}`, { headers: staffH });
        const s1815Buf = bufRes.data.slots.find((s: any) => s.value === "18:15");
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { bufferMin: 0 } });

        const b2b = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: tr45.id, doctorId: doc.id, date: day, time: "18:00" }) });
        if (b2b.data?.appointment?.id) await prisma.appointment.delete({ where: { id: b2b.data.appointment.id } });

        await prisma.systemSettings.update({ where: { id: "settings" }, data: { slotPackingEnabled: false } });
        const pubUnpacked = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${tr45.id}`);

        const today = fmtDate(new Date());
        const todayRes = await reqJson(`${BACKEND}/api/appointments/availability?date=${today}&treatmentId=${tr45.id}`, { headers: staffH });
        const pastSlots = (todayRes.data.slots || []).filter((s: any) => s.reasonCode === "PAST").length;

        const doc2 = await prisma.doctor.create({
            data: { name: "Dr. 20m", role: "Associate", pmdcReg: "PMDC-20", qualifications: "BDS", experience: "2y", specialty: "General", operatory: "Chair 3", schedule: "12-16", slotDurationMin: 20, isActive: true, acceptingBookings: true },
        });
        await prisma.doctorTreatment.create({ data: { doctorId: doc2.id, treatmentId: tr30.id } });
        const doc2Slots = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${tr30.id}&doctorId=${doc2.id}`, { headers: staffH });
        await prisma.doctor.delete({ where: { id: doc2.id } });

        await prisma.appointment.delete({ where: { id: occ.id } });

        const [c1, c2] = await Promise.all([
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: tr30.id, doctorId: doc.id, date: day, time: "16:15" }) }),
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: owner.id, treatmentId: tr30.id, doctorId: doc.id, date: day, time: "16:15" }) }),
        ]);
        for (const r of [c1, c2]) if (r.data?.appointment?.id) await prisma.appointment.delete({ where: { id: r.data.appointment.id } }).catch(() => {});
        const cStat = [c1.status, c2.status].sort((a, b) => a - b);

        console.log("SLOT_15MIN_TEST:", {
            s1815_avail: s1815?.available,
            s1815_buf_reason: s1815Buf?.reasonCode,
            s1830_reason: s1830?.reasonCode,
            s1930_reason: s1930?.reasonCode,
            sBrk_reason: sBrk?.reasonCode,
            pubBookedLabel: pubBooked?.reasonLabel,
            pubHasSecret,
            packedCount: pub45.data.slots.length,
            unpackedCount: pubUnpacked.data.slots.length,
            pastSlotsToday: pastSlots,
            doc2Has1220: doc2Slots.data.slots.some((s: any) => s.value === "12:20"),
            concurrency: cStat,
        });
        if (!s1815?.available || s1815Buf?.reasonCode !== "BUFFER" || s1830?.reasonCode !== "BOOKED" || s1930?.reasonCode !== "ENDS_AFTER_CLOSING" || sBrk?.reasonCode !== "BREAK" || pubHasSecret || cStat[0] !== 201 || cStat[1] !== 409) {
            throw new Error("15-min slot test assertion failed");
        }
    } finally {
        await prisma.systemSettings.update({
            where: { id: "settings" },
            data: { slotDurationMin: origSettings.slotDurationMin, slotPackingEnabled: origSettings.slotPackingEnabled, breakStart: origSettings.breakStart, breakEnd: origSettings.breakEnd, bufferMin: origSettings.bufferMin },
        }).catch(() => {});
        await prisma.appointment.deleteMany({ where: { patientId: pat.id } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: pat.id } }).catch(() => {});
        await prisma.$disconnect();
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
