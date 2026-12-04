import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { PrismaClient } from "../backend/src/generated/client";

const ROOT = path.resolve(__dirname, "..");
const BACKEND = process.env.TEST_BACKEND_URL || "http://localhost:4001";
const FRONTEND = process.env.TEST_FRONTEND_URL || "http://localhost:3001";

function loadEnv(file: string): Record<string, string> {
    if (!fs.existsSync(file)) return {};
    return dotenv.parse(fs.readFileSync(file, "utf8"));
}

const backEnv = loadEnv(path.join(ROOT, "backend/.env"));
const frontEnv = loadEnv(path.join(ROOT, "frontend/.env"));
const JWT_SECRET = process.env.JWT_SECRET_KEY || backEnv.JWT_SECRET_KEY || backEnv.JWT_SECRET || frontEnv.JWT_SECRET_KEY || frontEnv.JWT_SECRET || "";
const BOT_SECRET = process.env.N8N_SECRET_KEY || backEnv.N8N_SECRET_KEY || "";
const TEST_DB_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || (backEnv.DATABASE_URL || "").replace(/\/elitedental(\?|$)/, "/elitedental_phase6_test$1");
if (!TEST_DB_URL.includes("elitedental_phase6_test") && !TEST_DB_URL.includes("elitedental_dev")) throw new Error("Refusing to run on non-test DB");
const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB_URL } } });

type RoleKey = "owner_doctor" | "owner_elevated" | "admin_only" | "doctor_only" | "staff" | "patient" | "unauth";
const ROLES: RoleKey[] = ["owner_doctor", "owner_elevated", "admin_only", "doctor_only", "staff", "patient", "unauth"];

async function reqJson(url: string, opts: RequestInit = {}) {
    const res = await fetch(url, opts);
    const text = await res.text();
    let data: any = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
}

function signToken(u: { id: string; email: string | null; role: string; roles: string[]; tokenVersion: number }) {
    return jwt.sign({ id: u.id, email: u.email, role: u.role, roles: u.roles, tokenVersion: u.tokenVersion }, JWT_SECRET, { expiresIn: "1h" });
}

async function main() {
    if (!JWT_SECRET) throw new Error("JWT_SECRET missing");
    const ownerRaw = await prisma.user.findFirstOrThrow({ where: { email: { in: ["elitedental@centre.com", "admin@elitedental.com"] } } });
    const owner = await prisma.user.update({ where: { id: ownerRaw.id }, data: { role: "DOCTOR", roles: ["DOCTOR", "ADMIN"] } });
    const treatment = await prisma.treatment.findFirstOrThrow({ where: { isActive: true, deletedAt: null } });
    const doctor = (await prisma.doctor.findFirst({ where: { isActive: true } })) || (await prisma.doctor.create({
        data: {
            name: "Dr. Test Lead",
            role: "Lead Dental Surgeon",
            pmdcReg: "PMDC-TEST-01",
            qualifications: "BDS",
            experience: "10 years",
            specialty: "General Dentistry",
            operatory: "Chair 1",
            schedule: "Mon-Sat 12-8",
            isLead: true,
            isActive: true,
        },
    }));

    const uid = crypto.randomBytes(4).toString("hex");
    const mkUser = (role: "ADMIN" | "DOCTOR" | "STAFF" | "PATIENT", tag: string) =>
        prisma.user.create({
            data: {
                name: `Step3 ${tag}`,
                email: `step3_${tag}_${uid}@test.local`,
                phone: `+92300${Math.floor(1000000 + Math.random() * 8999999)}`,
                passwordHash: owner.passwordHash,
                role,
                roles: [role],
                isActive: true,
            },
        });

    const [adminOnly, docOnly, staffUser, patientUser] = await Promise.all([
        mkUser("ADMIN", "admin"),
        mkUser("DOCTOR", "doc"),
        mkUser("STAFF", "staff"),
        mkUser("PATIENT", "pat"),
    ]);

    const origElevated = owner.adminElevatedUntil;
    const future = new Date(Date.now() + 10 * 60 * 1000);
    const createdApptIds: string[] = [];

    try {
        const start = new Date();
        start.setHours(22, 30, 0, 0);
        const end = new Date(start.getTime() + 15 * 60 * 1000);

        const appt = await prisma.appointment.create({
            data: {
                patientId: patientUser.id,
                treatmentId: treatment.id,
                doctorId: doctor.id,
                startTime: start,
                endTime: end,
                status: "ARRIVED",
                followUpInstruction: "Book follow-up in 10 days",
            },
        });
        createdApptIds.push(appt.id);

        await prisma.user.update({ where: { id: patientUser.id }, data: { medicalAlerts: "Penicillin allergy", allergies: ["Penicillin"], medications: ["Metformin"] } });
        await prisma.clinicalNote.create({
            data: {
                appointmentId: appt.id,
                doctorId: doctor.id,
                diagnosis: "SECRET_DIAGNOSIS_PULPITIS",
                treatmentDone: "SECRET_TREATMENT_RCT",
                remarks: "SECRET_REMARKS_RCT",
                prescription: "SECRET_RX_AMOXICILLIN",
                odontogramData: { "16": "caries" },
            },
        });
        await prisma.prescription.create({
            data: {
                patientId: patientUser.id,
                doctorId: doctor.id,
                doctorName: doctor.name,
                doctorPmdc: doctor.pmdcReg,
                entries: [{ drug: "SECRET_RX_ENTRY", dosage: "500mg" }],
                notes: "SECRET_RX_NOTE",
            },
        });
        const lab = await prisma.labOrder.create({
            data: {
                patientId: patientUser.id,
                doctorId: doctor.id,
                labName: "Pearl Lab",
                workType: "Crown",
                cost: 4500,
            },
        });

        const tokens: Record<RoleKey, string | null> = {
            owner_doctor: signToken(owner),
            owner_elevated: signToken(owner),
            admin_only: signToken(adminOnly),
            doctor_only: signToken(docOnly),
            staff: signToken(staffUser),
            patient: signToken(patientUser),
            unauth: null,
        };

        async function callAs(role: RoleKey, url: string, init: RequestInit = {}) {
            await prisma.user.update({
                where: { id: owner.id },
                data: { adminElevatedUntil: role === "owner_elevated" ? future : null },
            });
            const headers: Record<string, string> = { "Content-Type": "application/json", ...(init.headers as Record<string, string> || {}) };
            if (tokens[role]) {
                headers.Authorization = `Bearer ${tokens[role]}`;
                headers.Cookie = `session=${tokens[role]}`;
            }
            return reqJson(url, { ...init, headers });
        }

        const matrix: Array<{ name: string; expect: Record<RoleKey, number[]>; run: (r: RoleKey) => Promise<number> }> = [
            {
                name: "GET /api/admin/dashboard",
                expect: { owner_doctor: [403], owner_elevated: [200], admin_only: [200], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/admin/dashboard`)).status,
            },
            {
                name: "GET /api/staff",
                expect: { owner_doctor: [403], owner_elevated: [200], admin_only: [200], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/staff`)).status,
            },
            {
                name: "PUT /api/settings",
                expect: { owner_doctor: [403], owner_elevated: [200, 400], admin_only: [200, 400], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/settings`, { method: "PUT", body: JSON.stringify({ clinicName: "Elite Dental", allowStaffCompleteFallback: true }) })).status,
            },
            {
                name: "GET /api/appointments/:id",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [200], patient: [200], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/appointments/${appt.id}`)).status,
            },
            {
                name: "GET /api/appointments/:id/notes",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/appointments/${appt.id}/notes`)).status,
            },
            {
                name: "POST /api/appointments/:id/notes",
                expect: { owner_doctor: [201, 200], owner_elevated: [403], admin_only: [403], doctor_only: [201, 200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/appointments/${appt.id}/notes`, { method: "POST", body: JSON.stringify({ diagnosis: "Check", treatmentDone: "Exam", remarks: "Ok" }) })).status,
            },
            {
                name: "PATCH /api/appointments/:id/follow-up",
                expect: { owner_doctor: [200], owner_elevated: [403], admin_only: [403], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/appointments/${appt.id}/follow-up`, { method: "PATCH", body: JSON.stringify({ followUpInstruction: "Book follow-up in 10 days" }) })).status,
            },
            {
                name: "PATCH /api/appointments/:id/status (IN_PROGRESS)",
                expect: { owner_doctor: [200], owner_elevated: [403], admin_only: [403], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => {
                    await prisma.appointment.update({ where: { id: appt.id }, data: { status: "ARRIVED" } });
                    return (await callAs(r, `${BACKEND}/api/appointments/${appt.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "IN_PROGRESS" }) })).status;
                },
            },
            {
                name: "GET /api/patients/:id/history",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [200], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/patients/${patientUser.id}/history`)).status,
            },
            {
                name: "PATCH /api/patients/:id",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${BACKEND}/api/patients/${patientUser.id}`, { method: "PATCH", body: JSON.stringify({ medicalAlerts: "Penicillin allergy" }) })).status,
            },
            {
                name: "GET /api/prescriptions (Next)",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/prescriptions?patientId=${patientUser.id}`)).status,
            },
            {
                name: "POST /api/prescriptions (Next)",
                expect: { owner_doctor: [201, 400], owner_elevated: [403], admin_only: [403], doctor_only: [201, 400], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/prescriptions`, { method: "POST", body: JSON.stringify({ patientId: patientUser.id, entries: [{ medicine: "Amox", dosage: "500mg" }] }) })).status,
            },
            {
                name: "GET /api/lab-orders (Next)",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [200], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/lab-orders?patientId=${patientUser.id}`)).status,
            },
            {
                name: "PATCH /api/lab-orders/:id cost (Next)",
                expect: { owner_doctor: [403], owner_elevated: [200], admin_only: [200], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/lab-orders/${lab.id}`, { method: "PATCH", body: JSON.stringify({ cost: 5000 }) })).status,
            },
            {
                name: "PATCH /api/lab-orders/:id status (Next)",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [200], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/lab-orders/${lab.id}`, { method: "PATCH", body: JSON.stringify({ status: "RECEIVED" }) })).status,
            },
            {
                name: "GET /api/patient-files (Next)",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/patient-files?patientId=${patientUser.id}`)).status,
            },
            {
                name: "POST /api/consents (Next)",
                expect: { owner_doctor: [201, 400], owner_elevated: [403], admin_only: [403], doctor_only: [201, 400], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/consents`, { method: "POST", body: JSON.stringify({ patientId: patientUser.id, title: "Test", procedureName: "Check", content: "Consent text", signedByName: "Pat", signatureData: "data:image/png;base64,AA==" }) })).status,
            },
            {
                name: "PATCH /api/before-after publish (Next)",
                expect: { owner_doctor: [403], owner_elevated: [400], admin_only: [400], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/before-after`, { method: "PATCH", body: JSON.stringify({ id: "00000000-0000-0000-0000-000000000000", showOnWeb: true }) })).status,
            },
            {
                name: "GET /api/waitlist (disabled -> 404)",
                expect: { owner_doctor: [404], owner_elevated: [404], admin_only: [404], doctor_only: [404], staff: [404], patient: [404], unauth: [404] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/waitlist`)).status,
            },
            {
                name: "POST /api/waitlist (disabled -> 404)",
                expect: { owner_doctor: [404], owner_elevated: [404], admin_only: [404], doctor_only: [404], staff: [404], patient: [404], unauth: [404] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/waitlist`, { method: "POST", body: JSON.stringify({ patientName: "Test", patientPhone: "03001234567", preferredDate: "2026-12-10" }) })).status,
            },
            {
                name: "POST /api/lab-orders (Next)",
                expect: { owner_doctor: [201], owner_elevated: [201], admin_only: [201], doctor_only: [201], staff: [201], patient: [403], unauth: [401] },
                run: async (r) => {
                    const res = await callAs(r, `${FRONTEND}/api/lab-orders`, {
                        method: "POST",
                        body: JSON.stringify({ patientId: patientUser.id, labName: "Matrix Lab", workType: "Crown", toothNumbers: "#16", expectedDate: "2026-12-15", cost: r === "admin_only" || r === "owner_elevated" ? 3200 : 0 }),
                    });
                    if (res.data?.order?.id) {
                        await prisma.labOrder.deleteMany({ where: { id: res.data.order.id } });
                        if (res.data.order.expenseId) await prisma.expense.deleteMany({ where: { id: res.data.order.expenseId } });
                    }
                    return res.status;
                },
            },
            {
                name: "GET /api/closing/submit (Next)",
                expect: { owner_doctor: [403], owner_elevated: [200], admin_only: [200], doctor_only: [403], staff: [200], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/closing/submit`)).status,
            },
            {
                name: "PUT /api/settings/rules (Next)",
                expect: { owner_doctor: [403], owner_elevated: [200, 400], admin_only: [200, 400], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/settings/rules`, { method: "PUT", body: JSON.stringify({}) })).status,
            },
            {
                name: "GET /api/doctor-availability (Next)",
                expect: { owner_doctor: [403], owner_elevated: [200], admin_only: [200], doctor_only: [403], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/doctor-availability`)).status,
            },
            {
                name: "PATCH /api/patient-records/:id (Next)",
                expect: { owner_doctor: [200], owner_elevated: [200], admin_only: [200], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/patient-records/${patientUser.id}`, { method: "PATCH", body: JSON.stringify({ name: patientUser.name, phone: patientUser.phone, medicalAlerts: "Penicillin allergy" }) })).status,
            },
            {
                name: "GET /api/doctor/schedule (Next)",
                expect: { owner_doctor: [200], owner_elevated: [403], admin_only: [403], doctor_only: [200], staff: [403], patient: [403], unauth: [401] },
                run: async (r) => (await callAs(r, `${FRONTEND}/api/doctor/schedule`)).status,
            },
        ];

        let matrixFailures = 0;
        console.log("\n### ROLE MATRIX RESULTS");
        console.log("| Endpoint | owner_doctor | owner_elevated | admin_only | doctor_only | staff | patient | unauth | Pass |");
        console.log("|---|---|---|---|---|---|---|---|---|");
        for (const row of matrix) {
            const cols: string[] = [];
            let ok = true;
            for (const role of ROLES) {
                const st = await row.run(role);
                cols.push(String(st));
                if (!row.expect[role].includes(st)) ok = false;
            }
            if (!ok) matrixFailures++;
            console.log(`| ${row.name} | ${cols.join(" | ")} | ${ok ? "PASS" : "FAIL"} |`);
        }

        // 2. Background poll non-extension test (GET skips extend; non-GET still extends)
        const fixedExpiry = new Date(Date.now() + 3 * 60 * 1000);
        await prisma.user.update({ where: { id: owner.id }, data: { adminElevatedUntil: fixedExpiry } });
        await reqJson(`${BACKEND}/api/notifications`, { headers: { Authorization: `Bearer ${tokens.owner_elevated}`, "x-background-poll": "1" } });
        const afterPoll = await prisma.user.findUniqueOrThrow({ where: { id: owner.id }, select: { adminElevatedUntil: true } });
        const pollNotExtended = afterPoll.adminElevatedUntil?.getTime() === fixedExpiry.getTime();
        await reqJson(`${BACKEND}/api/admin/dashboard`, { headers: { Authorization: `Bearer ${tokens.owner_elevated}` } });
        const afterAdmin = await prisma.user.findUniqueOrThrow({ where: { id: owner.id }, select: { adminElevatedUntil: true } });
        const adminExtended = (afterAdmin.adminElevatedUntil?.getTime() || 0) > fixedExpiry.getTime();
        const fixedExpiry2 = new Date(Date.now() + 4 * 60 * 1000);
        await prisma.user.update({ where: { id: owner.id }, data: { adminElevatedUntil: fixedExpiry2 } });
        await reqJson(`${BACKEND}/api/admin/sync-calendar`, { method: "POST", headers: { Authorization: `Bearer ${tokens.owner_elevated}`, "x-background-poll": "1" } });
        const afterNonGetPoll = await prisma.user.findUniqueOrThrow({ where: { id: owner.id }, select: { adminElevatedUntil: true } });
        const nonGetExtended = (afterNonGetPoll.adminElevatedUntil?.getTime() || 0) > fixedExpiry2.getTime();
        console.log(`\nBG_POLL_TEST: pollNotExtended=${pollNotExtended}, adminExtended=${adminExtended}, nonGetWithHeaderExtended=${nonGetExtended}`);

        // 3. STAFF leak test + PATIENT followUpInstruction exclusion test + Lab cost null test
        const staffAppt = await callAs("staff", `${BACKEND}/api/appointments/${appt.id}`);
        const staffHist = await callAs("staff", `${BACKEND}/api/patients/${patientUser.id}/history`);
        const staffLab = await callAs("staff", `${FRONTEND}/api/lab-orders?patientId=${patientUser.id}`);
        const docLab = await callAs("doctor_only", `${FRONTEND}/api/lab-orders?patientId=${patientUser.id}`);
        const adminLab = await callAs("admin_only", `${FRONTEND}/api/lab-orders?patientId=${patientUser.id}`);
        const patAppt = await callAs("patient", `${BACKEND}/api/appointments/${appt.id}`);
        const staffDump = JSON.stringify({ staffAppt: staffAppt.data, staffHist: staffHist.data });
        const hasLeak = /SECRET_DIAGNOSIS|SECRET_REMARKS|SECRET_RX|odontogramData|clinicalNotes/.test(staffDump);
        const hasAlerts = staffDump.includes("Penicillin allergy") && staffDump.includes("Book follow-up in 10 days");
        const patHasFollowUp = "followUpInstruction" in (patAppt.data?.appointment || {});
        const staffLabCost = staffLab.data?.orders?.find((o: any) => o.id === lab.id)?.cost;
        const docLabCost = docLab.data?.orders?.find((o: any) => o.id === lab.id)?.cost;
        const adminLabCost = adminLab.data?.orders?.find((o: any) => o.id === lab.id)?.cost;
        console.log(`STAFF_LEAK_TEST: clean=${!hasLeak}, alertsAndFollowUpVisible=${hasAlerts}`);
        console.log(`STAFF_RAW_KEYS: appt=${Object.keys(staffAppt.data?.appointment || {}).join(",")}`);
        console.log(`STAFF_HIST_KEYS: patient=${Object.keys(staffHist.data?.patient || {}).join(",")}, apptsKeys=${Object.keys(staffHist.data?.appointments?.[0] || {}).join(",")}`);
        console.log(`LAB_COST_TEST: staff=${String(staffLabCost)}, doctor=${String(docLabCost)}, admin=${String(adminLabCost)}`);
        console.log(`PATIENT_FOLLOWUP_EXCLUDED: excluded=${!patHasFollowUp}`);

        // 4b. Admin clinical read deduplication test (10 min window)
        await prisma.auditLog.deleteMany({ where: { userId: adminOnly.id, action: "AUDIT_CLINICAL_VIEW" } });
        await callAs("admin_only", `${BACKEND}/api/appointments/${appt.id}/notes`);
        await callAs("admin_only", `${BACKEND}/api/appointments/${appt.id}/notes`);
        await callAs("admin_only", `${FRONTEND}/api/prescriptions?patientId=${patientUser.id}`);
        await callAs("admin_only", `${FRONTEND}/api/prescriptions?patientId=${patientUser.id}`);
        await callAs("admin_only", `${FRONTEND}/api/patient-files?patientId=${patientUser.id}`);
        await callAs("admin_only", `${FRONTEND}/api/patient-files?patientId=${patientUser.id}`);
        const auditCount = await prisma.auditLog.count({ where: { userId: adminOnly.id, action: "AUDIT_CLINICAL_VIEW" } });
        console.log(`ADMIN_CLINICAL_AUDIT_DEDUP: calls=6, auditRows=${auditCount}`);

        // 4c. Waitlist toggle-on restoration test (then off again)
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { waitlistEnabled: true } });
        const wlAdminOn = await callAs("admin_only", `${FRONTEND}/api/waitlist`);
        const wlStaffOn = await callAs("staff", `${FRONTEND}/api/waitlist`);
        const wlPatOn = await callAs("patient", `${FRONTEND}/api/waitlist`);
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { waitlistEnabled: false } });
        const wlAdminOff = await callAs("admin_only", `${FRONTEND}/api/waitlist`);
        console.log(`WAITLIST_TOGGLE_TEST: onAdmin=${wlAdminOn.status}, onStaff=${wlStaffOn.status}, onPat=${wlPatOn.status}, offAdmin=${wlAdminOff.status}`);

        // 4d. Lab order expense link + edge cases (2a-2f)
        const adminLabWithFee = await callAs("admin_only", `${FRONTEND}/api/lab-orders`, {
            method: "POST",
            body: JSON.stringify({ patientId: patientUser.id, labName: "Expense Lab", workType: "Denture", toothNumbers: "Upper", expectedDate: "2026-12-20", cost: 6500 }),
        });
        const newLabId = adminLabWithFee.data?.order?.id;
        const invalidLabJump = newLabId
            ? await callAs("staff", `${FRONTEND}/api/lab-orders/${newLabId}`, { method: "PATCH", body: JSON.stringify({ status: "DELIVERED" }) })
            : { status: 0 };
        const linkedExpenseId = adminLabWithFee.data?.order?.expenseId;
        const linkedExpense = linkedExpenseId ? await prisma.expense.findUnique({ where: { id: linkedExpenseId } }) : null;

        // 2b: update fee updates SAME expense
        await callAs("admin_only", `${FRONTEND}/api/lab-orders/${newLabId}`, { method: "PATCH", body: JSON.stringify({ cost: 7200 }) });
        const expAfterFeeUpdate = linkedExpenseId ? await prisma.expense.findUnique({ where: { id: linkedExpenseId } }) : null;

        // 2d: deleting linked expense from Expenses screen is blocked (409)
        const delLinkedExp = linkedExpenseId ? await callAs("admin_only", `${FRONTEND}/api/expenses/${linkedExpenseId}`, { method: "DELETE" }) : { status: 0 };

        // 2c: closed day blocks fee change (409)
        let closedDayStatus = 0;
        let closedDayError = "";
        if (linkedExpense) {
            const kDate = new Date(linkedExpense.expenseDate.toISOString().slice(0, 10) + "T00:00:00.000Z");
            await prisma.dailyClosing.upsert({
                where: { closingDate: kDate },
                update: { status: "APPROVED" },
                create: { closingDate: kDate, expectedCash: 0, actualCash: 0, variance: 0, status: "APPROVED" },
            });
            const blocked = await callAs("admin_only", `${FRONTEND}/api/lab-orders/${newLabId}`, { method: "PATCH", body: JSON.stringify({ cost: 8000 }) });
            closedDayStatus = blocked.status;
            closedDayError = blocked.data?.error || "";
            await prisma.dailyClosing.deleteMany({ where: { closingDate: kDate } });
        }

        // 2a: STAFF cannot cancel lab order with cost > 0 (403); ADMIN can cancel and voids linked expense
        const staffCancelWithFee = await callAs("staff", `${FRONTEND}/api/lab-orders/${newLabId}`, { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) });
        await callAs("admin_only", `${FRONTEND}/api/lab-orders/${newLabId}`, { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) });
        const expAfterCancel = linkedExpenseId ? await prisma.expense.findUnique({ where: { id: linkedExpenseId } }) : null;

        // 4e. Multi-doctor isolation test (second doctor cannot write notes on Dr. 1's appointment)
        const doc2Profile = await prisma.doctor.create({
            data: { userId: docOnly.id, name: "Dr. Kashif", role: "Associate Dentist", pmdcReg: "PMDC-KASHIF-02", qualifications: "BDS", experience: "5 years", specialty: "General Dentistry", operatory: "Chair 2", schedule: "Mon-Sat", isActive: true },
        });
        await prisma.appointment.update({ where: { id: appt.id }, data: { doctorId: doctor.id } });
        const doc2NoteOnDoc1Appt = await callAs("doctor_only", `${BACKEND}/api/appointments/${appt.id}/notes`, {
            method: "POST",
            body: JSON.stringify({ diagnosis: "Cross-doc", treatmentDone: "Blocked" }),
        });
        const doc2OtherCount = await prisma.appointment.count({ where: { doctorId: doc2Profile.id } });
        await prisma.doctor.deleteMany({ where: { id: doc2Profile.id } });
        console.log(`MULTI_DOC_ISOLATION: doc2WriteDoc1Note=${doc2NoteOnDoc1Appt.status}, doc2ApptCount=${doc2OtherCount}, staffCancelLabWithFee=${staffCancelWithFee.status}`);

        // 2f: sample AuditLog rows for lab status + waitlistEnabled
        await callAs("owner_elevated", `${BACKEND}/api/settings`, { method: "PUT", body: JSON.stringify({ waitlistEnabled: true }) });
        await callAs("owner_elevated", `${BACKEND}/api/settings`, { method: "PUT", body: JSON.stringify({ waitlistEnabled: false }) });
        const sampleLabAudit = await prisma.auditLog.findFirst({ where: { entity: "LabOrder", entityId: newLabId, action: "UPDATE_LAB_ORDER" }, orderBy: { createdAt: "desc" } });
        const sampleWlAudit = await prisma.auditLog.findFirst({ where: { entity: "SystemSettings", action: "UPDATE_SETTINGS" }, orderBy: { createdAt: "desc" } });

        if (newLabId) await prisma.labOrder.deleteMany({ where: { id: newLabId } });
        if (linkedExpenseId) await prisma.expense.deleteMany({ where: { id: linkedExpenseId } });
        console.log(`LAB_EXPENSE_AND_TRANSITION_TEST: invalidJump=${invalidLabJump.status}, doctorName=${adminLabWithFee.data?.order?.doctor?.name || "none"}, initialExp=${linkedExpense?.amount || 0}, updatedSameExp=${expAfterFeeUpdate?.amount || 0}, delBlocked=${delLinkedExp.status}, closedDay=${closedDayStatus} (${closedDayError}), voidedOnCancel=${Boolean(expAfterCancel?.deletedAt)}`);
        console.log(`SAMPLE_AUDIT_LAB: ${JSON.stringify(sampleLabAudit?.details || {})}`);
        console.log(`SAMPLE_AUDIT_WAITLIST: ${JSON.stringify(sampleWlAudit?.details || {})}`);

        // 4. allowStaffCompleteFallback test
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { allowStaffCompleteFallback: false } });
        await prisma.appointment.update({ where: { id: appt.id }, data: { status: "ARRIVED" } });
        const whenFalse = await callAs("staff", `${BACKEND}/api/appointments/${appt.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "COMPLETED", reason: "Doctor left" }) });
        await prisma.systemSettings.update({ where: { id: "settings" }, data: { allowStaffCompleteFallback: true } });
        const whenNoReason = await callAs("staff", `${BACKEND}/api/appointments/${appt.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "COMPLETED" }) });
        const whenReason = await callAs("staff", `${BACKEND}/api/appointments/${appt.id}/status`, { method: "PATCH", body: JSON.stringify({ status: "COMPLETED", reason: "Doctor left early" }) });
        console.log(`STAFF_COMPLETE_FALLBACK_TEST: falseStatus=${whenFalse.status}, noReasonStatus=${whenNoReason.status}, withReasonStatus=${whenReason.status}`);

        // 5. Bot regression
        const tomorrowDate = new Date(Date.now() + 2 * 86400000);
        if (tomorrowDate.getDay() === 0) tomorrowDate.setDate(tomorrowDate.getDate() + 1);
        const tomorrow = tomorrowDate.toISOString().slice(0, 10);
        const botHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${BOT_SECRET}` };
        const avail = await reqJson(`${BACKEND}/api/bot/check-availability`, {
            method: "POST",
            headers: botHeaders,
            body: JSON.stringify({ date: tomorrow, time: "17:00", treatmentId: treatment.id }),
        });
        let botBookStatus = 0, botReschedStatus = 0, botCancelStatus = 0, botApptId = "";
        if (avail.status === 200) {
            const booked = await reqJson(`${BACKEND}/api/bot/book-appointment`, {
                method: "POST",
                headers: botHeaders,
                body: JSON.stringify({ phone: patientUser.phone, patientName: patientUser.name, serviceType: treatment.name, date: tomorrow, time: "17:00" }),
            });
            botBookStatus = booked.status;
            botApptId = booked.data?.appointment?.id || "";
            if (botApptId) createdApptIds.push(botApptId);
            if (botApptId) {
                const resched = await reqJson(`${BACKEND}/api/bot/reschedule`, {
                    method: "PATCH",
                    headers: botHeaders,
                    body: JSON.stringify({ phone: patientUser.phone, appointmentId: botApptId, newDate: tomorrow, newTime: "18:00" }),
                });
                botReschedStatus = resched.status;
                const cancelled = await reqJson(`${BACKEND}/api/bot/cancel`, {
                    method: "PATCH",
                    headers: botHeaders,
                    body: JSON.stringify({ phone: patientUser.phone, appointmentId: botApptId }),
                });
                botCancelStatus = cancelled.status;
            }
        }
        const reminders = await reqJson(`${BACKEND}/api/bot/daily-reminders`, { headers: botHeaders });
        console.log(`BOT_REGRESSION: avail=${avail.status}, book=${botBookStatus}, resched=${botReschedStatus}, cancel=${botCancelStatus}, reminders=${reminders.status}`);

        // 6. Receptionist workflow regression (walk-in -> arrived -> cancel)
        const walkInRes = await callAs("staff", `${BACKEND}/api/admin/walk-in`, {
            method: "POST",
            body: JSON.stringify({
                patientId: patientUser.id,
                treatmentId: treatment.id,
                doctorId: doctor.id,
                date: tomorrow,
                time: "15:00",
            }),
        });
        const walkInId = walkInRes.data?.appointment?.id || "";
        if (walkInId) createdApptIds.push(walkInId);
        let recArrived = 0, recCancel = 0;
        if (walkInId) {
            recArrived = (await callAs("staff", `${BACKEND}/api/appointments/${walkInId}/status`, { method: "PATCH", body: JSON.stringify({ status: "ARRIVED" }) })).status;
            recCancel = (await callAs("staff", `${BACKEND}/api/appointments/${walkInId}/status`, { method: "PATCH", body: JSON.stringify({ status: "CANCELLED" }) })).status;
        }
        console.log(`RECEPTIONIST_REGRESSION: walkIn=${walkInRes.status}, arrived=${recArrived}, cancel=${recCancel}`);

        await prisma.labOrder.deleteMany({ where: { id: lab.id } });
        if (matrixFailures > 0 || !pollNotExtended || !adminExtended || !nonGetExtended || hasLeak || !hasAlerts || patHasFollowUp || staffLabCost !== null || docLabCost !== null || adminLabCost !== 5000 || auditCount !== 3 || wlAdminOn.status !== 200 || wlStaffOn.status !== 200 || wlPatOn.status !== 403 || wlAdminOff.status !== 404 || invalidLabJump.status !== 400 || linkedExpense?.amount !== 6500 || expAfterFeeUpdate?.amount !== 7200 || delLinkedExp.status !== 409 || closedDayStatus !== 409 || staffCancelWithFee.status !== 403 || !expAfterCancel?.deletedAt || doc2NoteOnDoc1Appt.status !== 403 || whenFalse.status !== 403 || whenNoReason.status !== 400 || whenReason.status !== 200) {
            process.exitCode = 1;
        }
    } finally {
        await prisma.clinicalNote.deleteMany({ where: { appointmentId: { in: createdApptIds } } }).catch(() => {});
        await prisma.prescription.deleteMany({ where: { patientId: patientUser.id } }).catch(() => {});
        await prisma.appointment.deleteMany({ where: { id: { in: createdApptIds } } }).catch(() => {});
        await prisma.auditLog.deleteMany({ where: { userId: { in: [adminOnly.id, docOnly.id, staffUser.id, patientUser.id] } } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: { in: [adminOnly.id, docOnly.id, staffUser.id, patientUser.id] } } }).catch(() => {});
        await prisma.user.update({ where: { id: owner.id }, data: { adminElevatedUntil: origElevated } }).catch(() => {});
        await prisma.$disconnect();
    }
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
