import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import { PrismaClient } from "../backend/src/generated/client";

const ROOT = path.resolve(__dirname, "..");
const BACKEND = process.env.TEST_BACKEND_URL || "http://localhost:4001";
const PHASE = process.argv[2] || "before";
const backEnv = dotenv.parse(fs.readFileSync(path.join(ROOT, "backend/.env"), "utf8"));
const JWT_SECRET = backEnv.JWT_SECRET_KEY || backEnv.JWT_SECRET || "";
const BOT_SECRET = backEnv.N8N_SECRET_KEY || "";
const DB_NAME = process.env.TEST_DB_NAME || "elitedental_phase6_test";
const TEST_DB_URL = (backEnv.DATABASE_URL || "").replace(/\/elitedental(\?|$)/, `/${DB_NAME}$1`);
const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

function fmtDate(d: Date): string {
    return d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
}

function nextWeekday(targetDay: number, minOffsetDays = 1): string {
    const d = new Date(Date.now() + minOffsetDays * 86400000);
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
    const doc = (await prisma.doctor.findFirst({ where: { isActive: true } })) || (await prisma.doctor.create({
        data: { userId: owner.id, name: "Dr. Test Lead", role: "Lead", pmdcReg: "PMDC-TEST-01", qualifications: "BDS", experience: "10y", specialty: "General", operatory: "Chair 1", schedule: "Mon-Sat", isLead: true, isActive: true },
    }));
    const stdTr = await prisma.treatment.findFirstOrThrow({ where: { isActive: true, deletedAt: null }, orderBy: { durationMin: "asc" } });
    const longTr = (await prisma.treatment.findFirst({ where: { isActive: true, deletedAt: null, durationMin: { gte: 45 } } })) || stdTr;

    const pat = await prisma.user.create({
        data: { name: "Char Pat", email: `char_${Date.now()}@test.local`, phone: `+92302${Math.floor(1000000 + Math.random() * 8999999)}`, passwordHash: owner.passwordHash, role: "PATIENT", roles: ["PATIENT"] },
    });

    const normalDay = nextWeekday(2, 2);
    const nonWorkDay = nextWeekday(3, 2);
    const sundayDay = nextWeekday(0, 1);
    const holidayDay = nextWeekday(4, 3);
    const leaveDay = nextWeekday(5, 3);
    const todayDay = fmtDate(new Date());
    const beyondDay = fmtDate(new Date(Date.now() + 90 * 86400000));

    const origSettings = await prisma.systemSettings.findUniqueOrThrow({ where: { id: "settings" } });
    const origDoc = { unavailableFrom: doc.unavailableFrom, unavailableTo: doc.unavailableTo, unavailableReason: doc.unavailableReason };
    const fixtures: Record<string, any> = {};
    const botH = { "Content-Type": "application/json", Authorization: `Bearer ${BOT_SECRET}` };
    const staffH = { "Content-Type": "application/json", Authorization: `Bearer ${staffTok}` };
    const createdApptIds: string[] = [];

    async function probe(label: string, date: string, time: string, tr: typeof stdTr) {
        const pub = await reqJson(`${BACKEND}/api/appointments/availability?date=${date}&treatmentId=${tr.id}`);
        const stf = await reqJson(`${BACKEND}/api/appointments/availability?date=${date}&treatmentId=${tr.id}`, { headers: staffH });
        const bot = await reqJson(`${BACKEND}/api/bot/check-availability`, { method: "POST", headers: botH, body: JSON.stringify({ date, time, treatmentId: tr.id }) });

        // Walk-in probe
        const walkIn = await reqJson(`${BACKEND}/api/admin/walk-in`, {
            method: "POST", headers: staffH,
            body: JSON.stringify({ patientId: pat.id, treatmentId: tr.id, doctorId: doc.id, date, time }),
        });
        if (walkIn.data?.appointment?.id) {
            createdApptIds.push(walkIn.data.appointment.id);
            await prisma.appointment.delete({ where: { id: walkIn.data.appointment.id } }).catch(() => {});
        }

        // Bot book probe
        const botBook = await reqJson(`${BACKEND}/api/bot/book-appointment`, {
            method: "POST", headers: botH,
            body: JSON.stringify({ phone: pat.phone, patientName: pat.name, serviceType: tr.name, date, time }),
        });
        if (botBook.data?.appointment?.id) {
            createdApptIds.push(botBook.data.appointment.id);
            await prisma.appointment.delete({ where: { id: botBook.data.appointment.id } }).catch(() => {});
        }

        // Staff reschedule + Bot reschedule probes using a temporary future appointment
        const baseStart = new Date(`${normalDay}T18:00:00+05:00`);
        const baseAppt = await prisma.appointment.create({
            data: { patientId: pat.id, doctorId: doc.id, treatmentId: tr.id, startTime: baseStart, endTime: new Date(baseStart.getTime() + tr.durationMin * 60000), status: "SCHEDULED" },
        });
        createdApptIds.push(baseAppt.id);
        const staffResched = await reqJson(`${BACKEND}/api/appointments/${baseAppt.id}/reschedule`, {
            method: "PATCH", headers: staffH, body: JSON.stringify({ date, time }),
        });
        const botResched = await reqJson(`${BACKEND}/api/bot/reschedule`, {
            method: "PATCH", headers: botH, body: JSON.stringify({ phone: pat.phone, appointmentId: baseAppt.id, newDate: date, newTime: time }),
        });
        await prisma.appointment.delete({ where: { id: baseAppt.id } }).catch(() => {});

        fixtures[label] = {
            date,
            time,
            websiteAvailableCount: (pub.data.slots || []).filter((s: any) => s.available).length,
            staffAvailableCount: (stf.data.slots || []).filter((s: any) => s.available).length,
            botCheck: Boolean(bot.data.isAvailable),
            walkInStatus: walkIn.status,
            botBookStatus: botBook.status,
            staffReschedStatus: staffResched.status,
            botReschedStatus: botResched.status,
        };
    }

    try {
        await probe("1_normal_day", normalDay, "15:00", stdTr);

        await prisma.systemSettings.update({ where: { id: "settings" }, data: { weeklyWorkingDays: "Monday,Tuesday,Thursday,Friday,Saturday" } });
        await probe("2_non_working_weekday_wed", nonWorkDay, "15:00", stdTr);
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { weeklyWorkingDays: origSettings.weeklyWorkingDays } });

        await probe("3_sunday", sundayDay, "15:00", stdTr);

        const hol = await prisma.clinicHoliday.create({ data: { title: "Char Holiday", startDate: new Date(`${holidayDay}T00:00:00+05:00`), endDate: new Date(`${holidayDay}T23:59:59+05:00`), isActive: true } });
        await probe("4_clinic_holiday", holidayDay, "15:00", stdTr);
        await prisma.clinicHoliday.delete({ where: { id: hol.id } });

        await prisma.doctor.update({ where: { id: doc.id }, data: { unavailableFrom: new Date(`${leaveDay}T00:00:00+05:00`), unavailableTo: new Date(`${leaveDay}T23:59:59+05:00`), unavailableReason: "Char Leave" } });
        await probe("5_doctor_leave", leaveDay, "15:00", stdTr);
        await prisma.doctor.update({ where: { id: doc.id }, data: origDoc });

        await probe("6_today_past_excluded", todayDay, "12:00", stdTr);
        await probe("7_beyond_max_horizon", beyondDay, "15:00", stdTr);

        const occStart = new Date(`${normalDay}T15:00:00+05:00`);
        const occ = await prisma.appointment.create({ data: { patientId: owner.id, doctorId: doc.id, treatmentId: stdTr.id, startTime: occStart, endTime: new Date(occStart.getTime() + stdTr.durationMin * 60000), status: "SCHEDULED" } });
        await probe("8_occupied_slot_15_00", normalDay, "15:00", stdTr);
        await prisma.appointment.update({ where: { id: occ.id }, data: { status: "CANCELLED" } });
        await probe("9_freed_by_cancelled_15_00", normalDay, "15:00", stdTr);
        await prisma.appointment.delete({ where: { id: occ.id } });

        await probe("10_longer_treatment", normalDay, "19:30", longTr);
        await probe("11_near_midnight_karachi", normalDay, "23:30", stdTr);

        // Concurrency test: 2 simultaneous bookings of the exact same slot -> 1 x 201, 1 x 409
        const [c1, c2] = await Promise.all([
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, doctorId: doc.id, date: normalDay, time: "16:00" }) }),
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: owner.id, treatmentId: stdTr.id, doctorId: doc.id, date: normalDay, time: "16:00" }) }),
        ]);
        for (const r of [c1, c2]) {
            if (r.data?.appointment?.id) await prisma.appointment.delete({ where: { id: r.data.appointment.id } }).catch(() => {});
        }
        const cStatuses = [c1.status, c2.status].sort((a, b) => a - b);
        fixtures["12_concurrency_same_slot"] = { statuses: cStatuses, pass: cStatuses[0] === 201 && cStatuses[1] === 409 };
        console.log("CONCURRENCY_TEST:", fixtures["12_concurrency_same_slot"]);
        if (!fixtures["12_concurrency_same_slot"].pass) {
            throw new Error(`Concurrency test failed: got ${cStatuses.join(",")}, expected 201,409`);
        }

        const outPath = path.join(ROOT, `audit/availability-${PHASE}-fixtures.json`);
        fs.writeFileSync(outPath, JSON.stringify(fixtures, null, 2));
        console.log(`FIXTURES_SAVED (${PHASE}):`, outPath);
    } finally {
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { weeklyWorkingDays: origSettings.weeklyWorkingDays } }).catch(() => {});
        await prisma.doctor.update({ where: { id: doc.id }, data: origDoc }).catch(() => {});
        await prisma.appointment.deleteMany({ where: { patientId: pat.id } }).catch(() => {});
        await prisma.notificationLog.deleteMany({ where: { recipient: pat.phone || "" } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: pat.id } }).catch(() => {});
        await prisma.$disconnect();
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
