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
const BOT_SECRET = process.env.N8N_SECRET_KEY || backEnv.N8N_SECRET_KEY || "";
const DB_NAME = process.env.TEST_DB_NAME || "elitedental_phase6_test";
const DB_URL = process.env.DATABASE_URL || (backEnv.DATABASE_URL || "").replace(/\/elitedental(\?|$)/, `/${DB_NAME}$1`);
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });

const fmtDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
function nextWeekday(targetDay: number, minOffset = 2): string {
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
    const doc1 = await prisma.doctor.findFirstOrThrow({ where: { isActive: true }, orderBy: { isLead: "desc" } });
    const stdTr = await prisma.treatment.findFirstOrThrow({ where: { isActive: true, showOnWeb: true, deletedAt: null }, orderBy: { durationMin: "asc" } });
    const longTr = (await prisma.treatment.findFirst({ where: { isActive: true, deletedAt: null, durationMin: { gte: 45 } } })) || stdTr;
    await prisma.doctorTreatment.upsert({ where: { doctorId_treatmentId: { doctorId: doc1.id, treatmentId: stdTr.id } }, create: { doctorId: doc1.id, treatmentId: stdTr.id }, update: {} });
    await prisma.doctorTreatment.upsert({ where: { doctorId_treatmentId: { doctorId: doc1.id, treatmentId: longTr.id } }, create: { doctorId: doc1.id, treatmentId: longTr.id }, update: {} });

    const pat = await prisma.user.create({
        data: { name: "Step5B Pat", email: `s5b_${Date.now()}@test.local`, phone: `+92303${Math.floor(1000000 + Math.random() * 8999999)}`, passwordHash: owner.passwordHash, role: "PATIENT", roles: ["PATIENT"] },
    });
    const patTok = jwt.sign({ id: pat.id, email: pat.email, role: "PATIENT", roles: ["PATIENT"], tokenVersion: pat.tokenVersion }, JWT_SECRET, { expiresIn: "1h" });
    const staffH = { "Content-Type": "application/json", Authorization: `Bearer ${staffTok}` };
    const patH = { "Content-Type": "application/json", Authorization: `Bearer ${patTok}` };
    const botH = { "Content-Type": "application/json", Authorization: `Bearer ${BOT_SECRET}` };
    const day = nextWeekday(2, 10);
    const cleanupAppts: string[] = [];
    let doc2Id: string | null = null;

    try {
        for (const flag of ["acceptingBookings", "isActive"] as const) {
            const base = await prisma.appointment.create({ data: { patientId: pat.id, doctorId: doc1.id, treatmentId: stdTr.id, startTime: new Date(`${day}T17:00:00+05:00`), endTime: new Date(`${day}T17:30:00+05:00`), status: "SCHEDULED" } });
            cleanupAppts.push(base.id);
            await prisma.doctor.update({ where: { id: doc1.id }, data: { [flag]: false } });
            const webSlots = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${stdTr.id}`);
            const staffBook = await reqJson(`${BACKEND}/api/appointments`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, date: day, time: "14:00", bookedBy: "WALK_IN" }) });
            const walkIn = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, date: day, time: "14:00" }) });
            const resched = await reqJson(`${BACKEND}/api/appointments/${base.id}/reschedule`, { method: "PATCH", headers: staffH, body: JSON.stringify({ date: day, time: "14:00" }) });
            const botChk = await reqJson(`${BACKEND}/api/bot/check-availability`, { method: "POST", headers: botH, body: JSON.stringify({ date: day, time: "14:00", serviceType: stdTr.name }) });
            const botBook = await reqJson(`${BACKEND}/api/bot/book-appointment`, { method: "POST", headers: botH, body: JSON.stringify({ phone: pat.phone, patientName: pat.name, serviceType: stdTr.name, date: day, time: "14:00" }) });
            const botResched = await reqJson(`${BACKEND}/api/bot/reschedule`, { method: "PATCH", headers: botH, body: JSON.stringify({ phone: pat.phone, appointmentId: base.id, newDate: day, newTime: "14:00" }) });
            await prisma.doctor.update({ where: { id: doc1.id }, data: { [flag]: true } });
            await prisma.appointment.delete({ where: { id: base.id } }).catch(() => {});
            const blocked = webSlots.data.dayOff === true && staffBook.status === 400 && walkIn.status === 400 && resched.status === 400 && botChk.data.isAvailable === false && botBook.status === 400 && botResched.status === 400;
            console.log(`NON_BOOKABLE_${flag}:`, { blocked, statuses: [staffBook.status, walkIn.status, resched.status, botChk.data.isAvailable, botBook.status, botResched.status] });
            if (!blocked) throw new Error(`Doctor with ${flag}=false was bookable`);
        }

        const walkPast = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: longTr.id, date: day, time: "19:30" }) });
        if (walkPast.data?.appointment?.id) cleanupAppts.push(walkPast.data.appointment.id);
        const pastAudit = walkPast.data?.appointment?.id ? await prisma.auditLog.findFirst({ where: { entityId: walkPast.data.appointment.id, action: "WALK_IN_PAST_CLOSING" } }) : null;
        console.log("WALK_IN_PAST_CLOSING:", { status: walkPast.status, hasWarning: Boolean(walkPast.data?.warning), auditLogged: Boolean(pastAudit) });
        if (walkPast.status !== 201 || !walkPast.data?.warning || !pastAudit) throw new Error("Walk-in past closing failed");
        await prisma.auditLog.deleteMany({ where: { entityId: walkPast.data.appointment.id } });
        await prisma.appointment.delete({ where: { id: walkPast.data.appointment.id } });

        const webC = await reqJson(`${BACKEND}/api/appointments`, { method: "POST", headers: patH, body: JSON.stringify({ treatmentId: stdTr.id, date: day, time: "12:00" }) });
        const staffC = await reqJson(`${BACKEND}/api/appointments`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, date: day, time: "13:00", bookedBy: "WALK_IN" }) });
        const walkC = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, date: day, time: "14:00" }) });
        const botC = await reqJson(`${BACKEND}/api/bot/book-appointment`, { method: "POST", headers: botH, body: JSON.stringify({ phone: pat.phone, patientName: pat.name, serviceType: stdTr.name, date: day, time: "15:00" }) });
        for (const r of [webC, staffC, walkC, botC]) {
            if (r.status !== 201 || !r.data?.appointment?.doctorId) throw new Error(`Missing doctorId on create: ${r.status}`);
            cleanupAppts.push(r.data.appointment.id);
        }
        await prisma.appointment.deleteMany({ where: { id: { in: cleanupAppts } } });
        console.log("SINGLE_DOC_NON_NULL_DOCTORID:", { all201WithDoctorId: true });

        const doc2 = await prisma.doctor.create({
            data: { name: "Dr. Second Test", role: "Associate", pmdcReg: "PMDC-2", qualifications: "BDS", experience: "5y", specialty: "General", operatory: "Chair 2", schedule: "10-16", workDayStart: "10:00", workDayEnd: "16:00", isActive: true, acceptingBookings: true },
        });
        doc2Id = doc2.id;
        await prisma.doctorTreatment.create({ data: { doctorId: doc2.id, treatmentId: stdTr.id } });

        const d2Early = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${stdTr.id}&doctorId=${doc2.id}`);
        const d1Early = await reqJson(`${BACKEND}/api/appointments/availability?date=${day}&treatmentId=${stdTr.id}&doctorId=${doc1.id}`);
        const missingDoc = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, date: day, time: "15:00" }) });
        const b1 = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, doctorId: doc1.id, date: day, time: "15:00" }) });
        const anyPickDoc2 = await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, doctorId: "any", date: day, time: "15:00" }) });
        const [c1, c2] = await Promise.all([
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: stdTr.id, doctorId: doc2.id, date: day, time: "13:00" }) }),
            reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: owner.id, treatmentId: stdTr.id, doctorId: doc2.id, date: day, time: "13:00" }) }),
        ]);
        const unperf = longTr.id !== stdTr.id ? await reqJson(`${BACKEND}/api/admin/walk-in`, { method: "POST", headers: staffH, body: JSON.stringify({ patientId: pat.id, treatmentId: longTr.id, doctorId: doc2.id, date: day, time: "11:00" }) }) : { status: 400 };
        for (const r of [b1, anyPickDoc2, c1, c2]) {
            if (r.data?.appointment?.id) await prisma.appointment.delete({ where: { id: r.data.appointment.id } }).catch(() => {});
        }
        console.log("MULTI_DOCTOR_PROOF:", {
            d2Has10am: d2Early.data.slots?.some((s: any) => s.value === "10:00"),
            d1Has10am: d1Early.data.slots?.some((s: any) => s.value === "10:00"),
            missingDocStatus: missingDoc.status,
            bothDoctorsSameTime: [b1.status, anyPickDoc2.status],
            anyPickedDoc2: anyPickDoc2.data?.appointment?.doctorId === doc2.id,
            sameDocConcurrent: [c1.status, c2.status].sort((a, b) => a - b),
            unperformedTreatmentStatus: unperf.status,
        });
        if (!d2Early.data.slots?.some((s: any) => s.value === "10:00") || d1Early.data.slots?.some((s: any) => s.value === "10:00")) throw new Error("Separate schedule check failed");
        if (missingDoc.status !== 400 || b1.status !== 201 || anyPickDoc2.status !== 201 || anyPickDoc2.data?.appointment?.doctorId !== doc2.id || unperf.status !== 400) throw new Error("Multi-doctor booking rules failed");
    } finally {
        if (doc2Id) await prisma.doctor.delete({ where: { id: doc2Id } }).catch(() => {});
        await prisma.appointment.deleteMany({ where: { patientId: pat.id } }).catch(() => {});
        await prisma.notificationLog.deleteMany({ where: { recipient: pat.phone || "" } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: pat.id } }).catch(() => {});
        await prisma.$disconnect();
    }
}

main().catch((e) => { console.error(e); process.exit(1); });
