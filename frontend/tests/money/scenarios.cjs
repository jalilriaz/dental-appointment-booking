/**
 * Money rule scenarios. Run with `pnpm test:money`, which builds a disposable
 * database and starts a backend for it. Never point this at real data.
 */
const Module = require('module'), path = require('path'), crypto = require('crypto');
const FE = path.resolve(__dirname, '../..');
if (!/_moneytest(\?|$)/.test(process.env.DATABASE_URL || '')) throw new Error('refusing to run outside a *_moneytest database');
let session = '';
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'next/headers') return { cookies: async () => ({ get: (n) => (n === 'session' && session ? { value: session } : undefined) }), headers: async () => new Headers() };
  if (request === 'next/cache') return { revalidatePath() {}, revalidateTag() {} };
  return load.call(this, request, ...rest);
};
const prisma = require(FE + '/lib/prisma').default;
const { checkoutAppointment } = require(FE + '/app/actions/billing.ts');
const invoices = require(FE + '/app/api/invoices/route.ts');
const invoicePay = require(FE + '/app/api/invoices/[id]/route.ts');
const { getAgingReport } = require(FE + '/lib/data/agingReport.ts');
const { getDashboardData } = require(FE + '/lib/data/dashboard.ts');
const { buildAppointmentReceiptData } = require(FE + '/lib/receipt.ts');
const { issueRefund } = require(FE + '/lib/services/refunds.ts');
const { applyAppointmentCaseOutcome } = require(FE + '/lib/services/treatmentEpisodes.ts');
const API = process.env.NEXT_PUBLIC_API_URL;
let failed = 0;
const check = (n, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : ' ' + JSON.stringify(extra)}`); };
const api = async (p, method, body, token = session) => {
  const r = await fetch(API + p, { method, headers: { 'Content-Type': 'application/json', Cookie: `session=${token}` }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
const req = (body) => new Request('http://x/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const json = async (res) => ({ status: res.status, json: await res.json() });

(async () => {
  // Throwaway accounts with random passwords
  const password = crypto.randomBytes(18).toString('base64url');
  const hash = await require(FE + '/node_modules/bcryptjs').hash(password, 10);
  let doc;
  const account = async (role) => {
    const user = await prisma.user.create({ data: { name: `Money ${role}`, email: `${role.toLowerCase()}@moneytest.invalid`, password: hash, role } });
    // Doctors can only sign in once they have an active profile
    if (role === 'DOCTOR') doc = await prisma.doctor.create({ data: { userId: user.id, name: 'Money Doctor', role: 'Dentist', qualifications: 'BDS', experience: '1 year', specialty: 'General', operatory: 'Chair 1', schedule: 'Mon - Sat', isLead: true } });
    const res = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password }) });
    const token = res.headers.get('set-cookie')?.match(/session=([^;]+)/)?.[1];
    if (!token) throw new Error(`login failed for ${role}: ${res.status}`);
    return { user, token };
  };
  const { token: admin } = await account('ADMIN');
  const { token: staff } = await account('STAFF');
  const { token: doctor } = await account('DOCTOR');
  await prisma.systemSettings.upsert({ where: { id: 'settings' }, update: { staffMaxDiscountPercent: 10 }, create: { id: 'settings', staffMaxDiscountPercent: 10 } });
  const treatment = await prisma.treatment.create({ data: { name: 'Money Test Filling ' + Date.now(), price: 10000, durationMin: 10, isMultiSession: false } });
  let n = 0;
  const patient = () => prisma.user.create({ data: { name: `Money Test ${++n}`, role: 'PATIENT', phone: `+92388${Date.now() % 1000000}${n}` } });
  const visit = async (p, extra = {}) => {
    const start = new Date(Date.now() - 86400000 * 3 - n++ * 3600000);
    return prisma.appointment.create({ data: { patientId: p.id, treatmentId: treatment.id, doctorId: doc.id, startTime: start, endTime: new Date(+start + 600000), status: 'SCHEDULED', price: 10000, ...extra } });
  };
  const money = async (id) => {
    const a = await prisma.appointment.findUnique({ where: { id }, include: { payments: true } });
    return { paid: a.amountPaid, rows: a.payments.length, sum: a.payments.reduce((s, x) => s + x.amount, 0), status: a.status, price: a.price };
  };
  const owed = async (p) => (await getAgingReport()).rows.filter((r) => r.patientId === p.id).map((r) => `${r.kind}:${r.balance}`);
  const checkout = (id, amount, extra = {}) => checkoutAppointment({ appointmentId: id, amountCollected: amount, billedPrice: 10000, discount: 0, ...extra });

  const invoice = async (p, items, payments, appointmentId) => json(await invoices.POST(req({ patientId: p.id, appointmentId, items, payments })));
  const item = (extra = {}) => ({ treatmentId: treatment.id, description: 'Filling', rate: 10000, quantity: 1, ...extra });
  console.log('--- status changes');
  let p = await patient(), a = await visit(p, { amountPaid: 700 });
  session = staff;
  let r = await api(`/api/appointments/${a.id}/status`, 'PATCH', { status: 'ARRIVED', amountPaid: 0 });
  check('status change carrying money is rejected', r.status === 400, r);
  r = await api(`/api/appointments/${a.id}/status`, 'PATCH', { status: 'ARRIVED' });
  check('plain status change keeps collected money', r.status === 200 && (await money(a.id)).paid === 700, r);

  console.log('--- double payments');
  p = await patient(); a = await visit(p);
  let both = await Promise.all([checkout(a.id, 4000), checkout(a.id, 4000)]);
  let m = await money(a.id);
  check('simultaneous checkouts record one payment', both.filter((x) => x.success).length === 1 && m.rows === 1 && m.paid === 4000, { both: both.map((x) => x.error), m });
  r = await checkout(a.id, 4000);
  check('checking out again is refused', !r.success && /already checked out/.test(r.error), r.error);
  p = await patient(); a = await visit(p);
  r = await checkout(a.id, 10001);
  check('cannot collect more than the balance', !r.success && /still due/.test(r.error) && (await money(a.id)).rows === 0, r.error);
  r = await checkout(a.id, 0);
  const later = await checkout(a.id, 10000);
  check('a visit checked out unpaid can still be collected once', r.success && later.success && (await money(a.id)).sum === 10000, [r.error, later.error]);
  p = await patient(); a = await visit(p, { status: 'CANCELLED' });
  r = await checkout(a.id, 100);
  check('cancelled visit cannot be checked out', !r.success, r);

  console.log('--- discount cap');
  p = await patient(); a = await visit(p);
  r = await checkout(a.id, 0, { discount: 2000 });
  check('staff over-cap discount refused', !r.success && /limit/.test(r.error), r.error);
  r = await checkout(a.id, 0, { billedPrice: 5000 });
  check('staff cannot get round it by lowering the price', !r.success && /limit/.test(r.error), r.error);
  r = await checkout(a.id, 9000, { discount: 1000 });
  check('staff discount at the cap accepted', r.success, r.error);
  p = await patient(); a = await visit(p, { discount: 3000 });
  r = await checkout(a.id, 7000, { discount: 3000 });
  check('discount already on the visit may be kept', r.success, r.error);
  session = admin; p = await patient(); a = await visit(p);
  r = await checkout(a.id, 5000, { discount: 5000 });
  check('admin is not capped', r.success, r.error);
  session = staff;
  p = await patient();
  r = await invoice(p, [item({ discountValue: 50, discountType: 'PERCENT' })], []);
  check('over-cap invoice discount refused', r.status === 403, r);
  r = await invoice(p, [item({ rate: 100 })], []);
  check('lowered invoice rate counts as discount', r.status === 403, r);
  r = await api('/api/patient-treatments', 'POST', { patientId: p.id, treatmentId: treatment.id, totalCost: 5000 });
  check('under-priced plan refused for staff', r.status === 403, r);

  console.log('--- booking and follow-on discounts');
  p = await patient(); a = await visit(p);
  r = await checkout(a.id, 0, { billedPrice: 100, packageCost: 10000, caseOutcome: 'COMPLETED' });
  check('package cost cannot hide a lowered visit price', !r.success && /limit/.test(r.error), r.error);
  p = await patient(); a = await visit(p);
  await checkout(a.id, 0, { billedPrice: 9000 });
  r = await checkout(a.id, 100, { billedPrice: 8100 });
  check('a second checkout cannot stack another discount', !r.success && /limit/.test(r.error), r.error);
  r = await invoice(p, [item({ rate: 8100 })], [], a.id);
  check('invoicing after checkout cannot stack another discount', r.status === 403, r);
  r = await invoice(p, [item({ rate: 9000 })], [], a.id);
  check('invoicing at the agreed price is accepted', r.status === 201, r);
  p = await patient(); a = await visit(p);
  r = await invoice(p, [{ description: 'Custom', rate: 100, quantity: 1 }], [], a.id);
  check('custom line cannot replace the visit price', r.status === 403, r);
  const day = new Date(Date.now() + 5 * 86400000); if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  const book = (body) => api('/api/admin/walk-in', 'POST', { date, time: '15:00', durationMin: 10, doctorId: doc.id, isEmergency: true, ...body });
  const owner = await patient();
  const cheap = await prisma.patientTreatment.create({ data: { patientId: owner.id, treatmentId: treatment.id, totalCost: 100, clinicalStatus: 'IN_PROGRESS' } });
  const dear = await prisma.treatment.create({ data: { name: 'Money Test Implant ' + Date.now(), price: 90000, durationMin: 10, isMultiSession: false } });
  r = await book({ patientId: owner.id, fullName: owner.name, phone: owner.phone, treatmentId: dear.id, patientTreatmentId: cheap.id });
  check('cannot book a costly procedure onto a cheaper plan', r.status === 400 && /different patient or procedure/.test(r.json.error), r);
  const other = await patient();
  r = await book({ patientId: other.id, fullName: other.name, phone: other.phone, treatmentId: treatment.id, patientTreatmentId: cheap.id });
  check("cannot book onto another patient's plan", r.status === 400 && /different patient or procedure/.test(r.json.error), r);
  r = await book({ patientId: owner.id, fullName: owner.name, phone: owner.phone, treatmentId: treatment.id, patientTreatmentId: cheap.id });
  check('booking onto the matching plan still works', r.status < 300, r);

  console.log('--- invoicing and receivables');
  p = await patient(); a = await visit(p);
  r = await invoice(p, [item()], [{ amount: 3000, method: 'CASH' }], a.id);
  check('partial invoice on a visit is owed once', r.status === 201 && (await owed(p)).join() === 'Care plan:7000', [r, await owed(p)]);
  r = await invoice(p, [item()], [], a.id);
  check('same visit cannot be invoiced twice', r.status === 409 && (await money(a.id)).paid === 3000, r);
  p = await patient(); a = await visit(p); await checkout(a.id, 10000);
  r = await invoice(p, [item()], [], a.id);
  check('checked-out visit cannot be billed again', r.status === 409 && (await money(a.id)).paid === 10000, r);
  p = await patient();
  r = await invoice(p, [item()], []);
  check('unpaid invoice without a visit shows as owed', (await owed(p)).join() === 'Invoice:10000', await owed(p));
  const again = await invoice(p, [item()], []);
  check('immediate duplicate invoice refused', again.status === 409, again);
  const invId = r.json.invoice.id;
  const pay = async (amount, id = invId) => json(await invoicePay.POST(req({ payments: [{ amount, method: 'CASH' }] }), { params: Promise.resolve({ id }) }));
  both = await Promise.all([pay(4000), pay(4000)]);
  check('simultaneous invoice payments record one', both.map((x) => x.status).sort().join() === '200,409', both.map((x) => x.status));
  check('paid-down invoice is owed once', (await owed(p)).join() === 'Care plan:6000', await owed(p));
  r = await pay(7000);
  check('invoice cannot be overpaid later', r.status === 400, r);
  p = await patient(); a = await visit(p);
  r = await invoice(p, [item()], [], a.id);
  check('unpaid invoice on a visit is owed once', (await owed(p)).join() === 'Invoice:10000', await owed(p));
  await pay(2500, r.json.invoice.id);
  m = await money(a.id);
  check('...and still once after a part payment', (await owed(p)).join() === 'Care plan:7500' && m.paid === 2500, [await owed(p), m]);
  const dash = await getDashboardData('ADMIN').catch((e) => e.message);
  const total = (await getAgingReport()).summary.total;
  check('dashboard outstanding equals the receivables total', dash.kpis?.outstandingBalance === total, [dash.kpis?.outstandingBalance ?? dash, total]);

  console.log('--- plans, installments and doctors');
  p = await patient();
  r = await api('/api/patient-treatments', 'POST', { patientId: p.id, treatmentId: treatment.id, totalCost: 10000 }, doctor);
  check('doctor cannot create a plan or take money', r.status === 403, r);
  r = await api('/api/patient-treatments', 'POST', { patientId: p.id, treatmentId: treatment.id, totalCost: 10000, initialPayment: 20000 });
  check('down payment above the total refused', r.status === 400, r);
  r = await api('/api/patient-treatments', 'POST', { patientId: p.id, treatmentId: treatment.id, totalCost: 10000, initialPayment: 1000 });
  const planId = r.json.id;
  check('staff can create a plan at list price', r.status === 201, r);
  both = await Promise.all([1, 2].map(() => api(`/api/patient-treatments/${planId}/payments`, 'POST', { amount: 3000, method: 'CASH' })));
  check('simultaneous installments record one', both.map((x) => x.status).sort().join() === '201,409', both);
  r = await api(`/api/patient-treatments/${planId}/payments`, 'POST', { amount: 6001, method: 'CASH' });
  check('installment above the balance refused', r.status === 400, r);
  check('plan balance is right', (await owed(p)).join() === 'Care plan:6000', await owed(p));

  console.log('--- patient safety');
  p = await patient();
  await prisma.user.update({ where: { id: p.id }, data: { medicalAlerts: 'Penicillin allergy' } });
  const rebook = (who, extra) => book({ patientId: who.id, fullName: who.name, phone: who.phone, treatmentId: treatment.id, ...extra });
  const alerts = async () => (await prisma.user.findUnique({ where: { id: p.id } })).medicalAlerts;
  r = await rebook(p, { medicalAlerts: '' });
  check('booking with an empty alert field keeps the alert', r.status < 300 && (await alerts()) === 'Penicillin allergy', [r, await alerts()]);
  r = await rebook(p, { time: '15:10', medicalAlerts: 'Penicillin allergy, Asthma' });
  check('booking can still update the alert', (await alerts()) === 'Penicillin allergy, Asthma', [r, await alerts()]);
  const prices = async (who) => (await prisma.appointment.findMany({ where: { patientId: who.id }, orderBy: { startTime: 'asc' } })).map((x) => [x.price, Boolean(x.patientTreatmentId)].join()).join(' ');
  p = await patient();
  await rebook(p, { time: '16:00' });
  await rebook(p, { time: '16:10' });
  check('a repeat of a one-off procedure is charged again', (await prices(p)) === '10000,false 10000,false', await prices(p));
  const braces = await prisma.treatment.create({ data: { name: 'Money Test Braces ' + Date.now(), price: 50000, durationMin: 10, isMultiSession: true } });
  p = await patient();
  await rebook(p, { treatmentId: braces.id, time: '17:00' });
  await rebook(p, { treatmentId: braces.id, time: '17:10' });
  const plan = await prisma.patientTreatment.findFirst({ where: { patientId: p.id } });
  check('a multi-visit procedure still joins one plan', plan?.totalCost === 50000 && (await prices(p)) === '0,true 0,true', [plan?.totalCost, await prices(p)]);
  p = await patient();
  await visit(p, { treatmentId: braces.id, price: 50000, status: 'COMPLETED', checkoutTime: new Date() });
  await rebook(p, { treatmentId: braces.id, time: '17:20' });
  check('a finished, billed visit is not merged', (await prisma.patientTreatment.count({ where: { patientId: p.id } })) === 0, await prices(p));

  console.log('--- saved checkout records');
  const staffId = (await prisma.user.findFirstOrThrow({ where: { email: 'staff@moneytest.invalid' } })).id;
  const adminId = (await prisma.user.findFirstOrThrow({ where: { email: 'admin@moneytest.invalid' } })).id;
  const saved = async (id) => {
    const a = await prisma.appointment.findUnique({ where: { id }, include: { payments: true } });
    return { a, row: a.payments[0], rows: a.payments.length };
  };
  const correct = ({ a, row, rows }, amount, method) =>
    rows === 1 && row.amount === amount && row.method === method && row.type === 'PAYMENT' && row.recordedById === staffId &&
    row.patientTreatmentId === a.patientTreatmentId && a.amountPaid === amount && a.status === 'COMPLETED' &&
    a.checkedOutByDoctorId === doc.id && Boolean(a.checkoutTime) && Math.abs(Date.now() - row.date.getTime()) < 60000;
  // The dashboard passes one object
  p = await patient(); a = await visit(p);
  r = await checkout(a.id, 2500, { paymentMethod: 'CARD', checkedOutByDoctorId: doc.id, notes: 'Desk note' });
  let s = await saved(a.id);
  check('dashboard checkout saves amount, method, staff, plan and visit', r.success && correct(s, 2500, 'CARD') && s.row.notes === 'Desk note', [r.error, s]);
  // The Appointments page passes positional arguments
  p = await patient(); a = await visit(p);
  r = await checkoutAppointment(a.id, 3000, undefined, 10000, 500, { paymentMethod: 'JAZZCASH', checkedOutByDoctorId: doc.id });
  s = await saved(a.id);
  check('appointments-page checkout saves the same fields', r.success && correct(s, 3000, 'JAZZCASH') && s.a.discount === 500, [r.error, s]);
  check('its plan total is the discounted price', (await prisma.patientTreatment.findUnique({ where: { id: s.a.patientTreatmentId } })).totalCost === 9500);

  console.log('--- refunds');
  const refund = (paymentId, amount) => issueRefund({ refundedPaymentId: paymentId, amount, method: 'CASH', notes: 'test refund', actorUserId: adminId });
  p = await patient();
  r = await invoice(p, [item()], [{ amount: 10000, method: 'CASH' }]);
  const paidInvoice = r.json.invoice.id;
  const original = await prisma.payment.findFirstOrThrow({ where: { invoiceId: paidInvoice } });
  both = await Promise.all([refund(original.id, 6000), refund(original.id, 6000)]);
  let inv = await prisma.invoice.findUnique({ where: { id: paidInvoice } });
  check('simultaneous refunds cannot exceed the payment', both.filter((x) => x.success).length === 1, both.map((x) => x.error));
  check('refunded invoice shows the money as due again', inv.paidAmount === 4000 && inv.dueAmount === 6000 && inv.status === 'PARTIAL', inv);
  check('...and receivables agree', (await owed(p)).join() === 'Care plan:6000', await owed(p));
  r = await refund(original.id, 4000);
  inv = await prisma.invoice.findUnique({ where: { id: paidInvoice } });
  check('fully refunded invoice is unpaid', r.success && inv.status === 'UNPAID' && inv.dueAmount === 10000, [r.error, inv]);

  console.log('--- discounted visit becomes a plan');
  p = await patient();
  await visit(p, { treatmentId: braces.id, price: 50000, discount: 5000 });
  await rebook(p, { treatmentId: braces.id, time: '18:00' });
  let kept = await prisma.patientTreatment.findFirst({ where: { patientId: p.id } });
  check('booking a second session keeps the discount', kept?.totalCost === 45000, kept);
  p = await patient(); a = await visit(p, { discount: 1000 });
  await applyAppointmentCaseOutcome(a.id, 'ONGOING', adminId);
  kept = await prisma.patientTreatment.findFirst({ where: { patientId: p.id } });
  check('opening a case keeps the discount', kept?.totalCost === 9000, kept);

  console.log('--- remaining money items');
  const { getProfitReport } = require(FE + '/lib/data/financeReports.ts');
  const { submitDailyClosingCount, approveDailyClosing } = require(FE + '/lib/services/dailyClosing.ts');
  const otherUser = await prisma.user.create({ data: { email: 'doctor2@moneytest.invalid', name: 'Second Doctor', role: 'DOCTOR' } });
  const doc2 = await prisma.doctor.create({ data: { userId: otherUser.id, name: 'Second Doctor', role: 'Dentist', qualifications: 'BDS', experience: '1 year', specialty: 'General', operatory: 'Chair 2', schedule: 'Mon - Sat' } });
  const dayKey = (offset) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(Date.now() + offset * 86400000));
  const earned = async (id) => (await getProfitReport(dayKey(0), dayKey(0), id)).doctorBreakdown.find((d) => d.doctorId === id)?.payments ?? 0;
  const before = [await earned(doc.id), await earned(doc2.id)];
  p = await patient();
  r = await invoice(p, [item({ performedByDoctorId: doc.id }), item({ rate: 30000, performedByDoctorId: doc2.id })], [{ amount: 20000, method: 'CASH' }]);
  const gained = [(await earned(doc.id)) - before[0], (await earned(doc2.id)) - before[1]];
  check('invoice revenue is split between the performing doctors', gained.join() === '5000,15000', [r.json?.error, gained]);
  const count = (offset) => ({ dateKey: dayKey(offset), openingCash: 0, actualCash: 0 });
  const refused = (promise) => promise.then(() => false, (e) => e.message);
  check('a future day cannot be submitted', /future/.test(await refused(submitDailyClosingCount({ ...count(2), userId: staffId }))));
  check('a future day cannot be approved', /future/.test(await refused(approveDailyClosing({ ...count(2), adminUserId: adminId }))));
  check('approving a changed opening cash needs a note', /note/.test(await refused(approveDailyClosing({ ...count(-30), openingCash: 999999, adminUserId: adminId }))));
  p = await patient(); const todayStart = new Date();
  const queued = await visit(p, { startTime: todayStart, endTime: new Date(+todayStart + 600000), price: 8000, discount: 1000 });
  const onDash = (await getDashboardData('STAFF')).queueAppointments.find((x) => x.id === queued.id);
  check('staff checkout on the dashboard sees the booked fee', onDash?.price === 8000 && onDash?.discount === 1000, onDash);
  p = await patient(); a = await visit(p, { treatmentId: braces.id, doctorId: doc2.id, price: 50000, startTime: new Date(Date.now() - 86400000 * 9), endTime: new Date(Date.now() - 86400000 * 9 + 1800000) });
  let nextDay = 3;
  while (new Date(dayKey(nextDay) + 'T12:00:00Z').getUTCDay() === 0) nextDay++;
  r = await checkout(a.id, 1000, { billedPrice: 50000, nextSessionDate: dayKey(nextDay), nextSessionTime: '15:00', nextSessionFee: 5000 });
  const next = await prisma.appointment.findFirst({ where: { patientId: p.id, id: { not: a.id } } });
  check('next visit keeps doctor, length and expected fee', next?.doctorId === doc2.id && next.plannedFee === 5000 && next.endTime - next.startTime === 1800000 && !/5,000/.test(next.notes), [r.error, r.nextSessionError, next]);

  console.log('--- each role reaches only its own data');
  {
    const signIn = async (name, role) => {
      const user = await prisma.user.create({ data: { name, email: `${name.toLowerCase().replace(/ /g, '.')}@moneytest.invalid`, password: hash, role } });
      const profile = role === 'DOCTOR' && await prisma.doctor.create({ data: { userId: user.id, name, role: 'Dentist', qualifications: 'BDS', experience: '1 year', specialty: 'General', operatory: 'Chair 2', schedule: 'Mon - Sat' } });
      const res = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password }) });
      return { user, doctorId: profile?.id, token: res.headers.get('set-cookie')?.match(/session=([^;]+)/)?.[1] };
    };
    const other = await signIn('Other Doctor', 'DOCTOR');
    const outsider = await signIn('Outsider Patient', 'PATIENT');
    const theirs = await patient();
    const theirVisit = await visit(theirs, { doctorId: other.doctorId, status: 'ARRIVED' });
    const mine = await patient();
    const myVisit = await visit(mine);
    const theirPlan = await prisma.patientTreatment.create({ data: { patientId: theirs.id, treatmentId: treatment.id, totalCost: 10000, totalSessions: 2 } });
    await prisma.appointment.update({ where: { id: theirVisit.id }, data: { patientTreatmentId: theirPlan.id } });
    const theirOrder = await prisma.labOrder.create({ data: { patientId: theirs.id, doctorId: other.doctorId, labName: 'Their Lab', workType: 'Crown', cost: 500 } });
    const theirRx = await prisma.prescription.create({ data: { patientId: theirs.id, prescribedById: other.user.id, doctorName: 'Other Doctor', entries: [] } });
    const theirFile = await prisma.patientFile.create({ data: { patientId: theirs.id, fileType: 'XRAY', title: 'Their x-ray', storagePath: 'none.png', mimeType: 'image/png', sizeBytes: 1, uploadedById: other.user.id } });

    const handler = (file) => require(`${FE}/app/api/${file}/route.ts`);
    const call = async (token, file, method, { query = '', body, id } = {}) => {
      session = token;
      const r = await handler(file)[method](new Request(`http://x/api${query}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), { params: Promise.resolve({ id }) });
      return { status: r.status, text: await r.text() };
    };
    const refusedFor = (r) => r.status === 403 || r.status === 404;

    // Doctor: another doctor's patient. The owner is tried too, so a refusal cannot pass by accident
    const q = `?patientId=${theirs.id}`;
    for (const [what, file, method, opts] of [
      ['prescriptions', 'prescriptions', 'GET', { query: q }],
      ['files list', 'patient-files', 'GET', { query: q }],
      ['before/after list', 'before-after', 'GET', { query: q }],
      ['patient edit', 'patient-records/[id]', 'PATCH', { id: theirs.id, body: { name: 'Changed' } }],
      ['new lab order', 'lab-orders', 'POST', { body: { patientId: theirs.id, workType: 'Crown' } }],
      ['new prescription', 'prescriptions', 'POST', { body: { patientId: theirs.id, entries: [{ drug: 'Paracetamol', dose: '500mg', frequency: 'TDS', duration: '3 days' }] } }],
      ['lab order change', 'lab-orders/[id]', 'PATCH', { id: theirOrder.id, body: { notes: 'x' } }],
      ['visit status', 'doctor/appointments/[id]/status', 'PATCH', { id: theirVisit.id, body: { status: 'COMPLETED' } }],
      ['clinical note', 'doctor/appointments/[id]/notes', 'POST', { id: theirVisit.id, body: { treatmentDone: 'x y' } }],
    ]) {
      const r1 = await call(doctor, file, method, opts);
      check(`doctor is refused another doctor's ${what}`, refusedFor(r1), r1);
    }
    const fileAttempt = await call(doctor, 'patient-files/[id]/download', 'GET', { id: theirFile.id });
    check("doctor is refused another doctor's file, and no view is logged", refusedFor(fileAttempt) && (await prisma.auditLog.count({ where: { entityId: theirFile.id } })) === 0, fileAttempt);
    for (const [what, file, opts, needle] of [
      ['prescription', 'prescriptions', {}, theirRx.id],
      ['file', 'patient-files', {}, theirFile.id],
      ['lab order', 'lab-orders', {}, theirOrder.id],
      ['searched lab order', 'lab-orders', { query: '?page=1&search=Crown' }, theirOrder.id],
    ]) {
      const a1 = await call(doctor, file, 'GET', opts), a2 = await call(other.token, file, 'GET', opts);
      check(`a doctor's ${what} list holds only their own patients`, a2.text.includes(needle) && a1.status === 200 && !a1.text.includes(needle), { a1, a2: a2.status });
    }
    for (const [what, p2] of [['visit', `/api/appointments/${theirVisit.id}`], ['treatment plan', `/api/patient-treatments/${theirPlan.id}`]]) {
      const a1 = await api(p2, 'GET', undefined, doctor), a2 = await api(p2, 'GET', undefined, other.token);
      check(`doctor is refused another doctor's ${what}`, a1.status === 403 && a2.status === 200, { a1, a2: a2.status });
    }
    let r1 = await api(`/api/patient-treatments/${theirPlan.id}/clinical-status`, 'PATCH', { clinicalStatus: 'COMPLETED' }, doctor);
    check("doctor cannot close another doctor's case", r1.status === 403, r1);
    r1 = await api('/api/appointments/doctor-book', 'POST', { patientId: theirs.id, treatmentId: treatment.id, date: '2031-03-04', time: '13:00' }, doctor);
    check("doctor cannot book another doctor's patient", r1.status === 403, r1);

    // A visit of one patient cannot be attached to another patient's records
    r1 = await call(doctor, 'lab-orders', 'POST', { body: { patientId: mine.id, appointmentId: theirVisit.id, workType: 'Crown' } });
    check("a lab order cannot point at another patient's visit", r1.status === 400 && r1.text.includes('different patient'), r1);
    r1 = await call(doctor, 'prescriptions', 'POST', { body: { patientId: mine.id, appointmentId: theirVisit.id, entries: [{ drug: 'Paracetamol', dose: '500mg', frequency: 'TDS', duration: '3 days' }] } });
    check("a prescription cannot point at another patient's visit", r1.status === 400 && r1.text.includes('different patient'), r1);
    r1 = await call(doctor, 'lab-orders', 'POST', { body: { patientId: mine.id, appointmentId: myVisit.id, workType: 'Crown' } });
    check("a lab order can point at the patient's own visit", r1.status === 201, r1);

    // Patient accounts reach none of it
    check('patient accounts cannot sign in', !outsider.token);
    // A patient session left over from the old portal, signed the way the server signs one
    const { SignJWT } = require(FE + '/node_modules/jose');
    const { id, email, name, role, tokenVersion } = outsider.user;
    outsider.token = await new SignJWT({ id, email, name, role, tokenVersion }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h')
      .sign(new TextEncoder().encode(process.env.JWT_SECRET_KEY || process.env.JWT_SECRET));
    check('the leftover patient session is recognised', (await api('/api/auth/me', 'GET', undefined, outsider.token)).status === 200);
    for (const p2 of [`/api/appointments/${theirVisit.id}`, `/api/patient-treatments/${theirPlan.id}`, '/api/appointments', `/api/patients/${theirs.id}`, `/api/patients/${theirs.id}/history`, '/api/staff/dashboard']) {
      r1 = await api(p2, 'GET', undefined, outsider.token);
      check(`patient is refused ${p2.replace(/[0-9a-f-]{36}/, ':id')}`, r1.status === 403, r1.status);
    }
    for (const file of ['prescriptions', 'patient-files', 'lab-orders']) {
      r1 = await call(outsider.token, file, 'GET', { query: q });
      check(`patient is refused ${file}`, r1.status === 403, r1.status);
    }

    // Staff: front desk work only; admin areas and clinical files stay closed
    for (const [file, method, opts] of [['patient-files', 'GET', { query: q }], ['before-after', 'GET', { query: q }], ['patient-files/[id]/download', 'GET', { id: theirFile.id }], ['staff-accounts', 'GET', {}], ['patient-records/[id]', 'DELETE', { id: theirs.id }]]) {
      r1 = await call(staff, file, method, opts);
      check(`staff is refused ${method} ${file}`, r1.status === 403, r1);
    }
    for (const token of [staff, doctor]) {
      r1 = await api('/api/staff', 'GET', undefined, token);
      check(`${token === staff ? 'staff' : 'doctor'} cannot list staff accounts`, r1.status === 403, r1.status);
    }
    session = staff;
  }

  console.log('--- security');
  const moneyKeys = /"(price|discount|amountPaid|plannedFee|totalCost|totalPaid|remainingDue|financialStatus|payments)":/;
  p = await patient(); a = await visit(p, { discount: 500 });
  await checkout(a.id, 1000, { discount: 500, caseOutcome: 'ONGOING' });
  const paidPlan = (await prisma.appointment.findUnique({ where: { id: a.id } })).patientTreatmentId;
  for (const [what, path] of [['plan', `/api/patient-treatments/${paidPlan}`], ['visit', `/api/appointments/${a.id}`]]) {
    const asDoctor = await api(path, 'GET', undefined, doctor);
    const asStaff = await api(path, 'GET');
    check(`doctor reads the ${what} without money fields`, asDoctor.status === 200 && !moneyKeys.test(JSON.stringify(asDoctor)) && moneyKeys.test(JSON.stringify(asStaff)), asDoctor);
  }
  const { loadPatientProfileBundle } = require(FE + '/lib/data/patientClinicalData.ts');
  const profile = await loadPatientProfileBundle(p.id, 'DOCTOR').catch((e) => ({ error: e.message }));
  check('doctor patient profile carries no money fields', Boolean(profile?.patient) && !moneyKeys.test(JSON.stringify(profile)), profile?.error);

  const { iat, exp } = JSON.parse(Buffer.from(staff.split('.')[1], 'base64url').toString());
  const closing = new Date(iat * 1000).setUTCHours(15, 0, 0, 0) / 1000; // 8 PM Karachi
  check('a login lasts until closing time, and at least an hour', Math.abs(exp - Math.max(closing, iat + 3600)) <= 5, { iat, exp });

  const login = async (email, ip) => (await fetch(process.env.NEXT_PUBLIC_API_URL + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ email, password: 'wrong-password' }) })).status;
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push(await login('admin@moneytest.invalid', `10.0.0.${i}`));
  check('rotating a forged address does not dodge the lockout', codes.at(-1) === 429, codes);
  const reset = async () => (await fetch(process.env.NEXT_PUBLIC_API_URL + '/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nobody@moneytest.invalid' }) })).status;
  const resets = [await reset(), await reset(), await reset(), await reset()];
  check('password reset mail is rate limited', resets.at(-1) === 429, resets);

  const { NextRequest } = require(FE + '/node_modules/next/server');
  const middleware = require(FE + '/middleware.ts').default;
  const send = async (method, origin) => (await middleware(new NextRequest('http://localhost:3000/api/refunds', { method, headers: { host: 'localhost:3000', ...(origin ? { origin } : {}) } }))).status;
  check('cross-site write is refused', (await send('POST', 'https://evil.example')) === 403 && (await send('DELETE', 'null')) === 403);
  check('own-site writes, reads and scripts pass', (await send('POST', 'http://localhost:3000')) !== 403 && (await send('POST')) !== 403 && (await send('GET', 'https://evil.example')) !== 403);

  console.log('--- visit length');
  const slot = async (time) => {
    const startTime = new Date(`2031-03-03T${time}:00+05:00`);
    const pt = await patient();
    return prisma.appointment.create({ data: { patientId: pt.id, doctorId: doc.id, treatmentId: treatment.id, startTime, endTime: new Date(startTime.getTime() + 600000), status: 'SCHEDULED' } });
  };
  const first = await slot('13:00');
  await slot('13:20');
  const extend = (durationMin, extra = {}, token) => api(`/api/appointments/${first.id}/duration`, 'PATCH', { durationMin, ...extra }, token);
  const minutes = async () => { const v = await prisma.appointment.findUnique({ where: { id: first.id } }); return [(v.endTime - v.startTime) / 60000, v.status, v.isEmergency]; };
  let res = await extend(20, {}, staff);
  check('staff extend a visit up to the next booking', res.status === 200 && (await minutes()).join() === '20,SCHEDULED,false', res);
  res = await extend(30);
  check('running into the next patient is refused and names them', res.status === 409 && res.json.clashes?.length === 1 && (await minutes())[0] === 20, res);
  res = await extend(30, { isEmergency: true });
  check('extend anyway works and marks an override', res.status === 200 && (await minutes()).join() === '30,SCHEDULED,true', res);
  check('a visit cannot be longer than four hours', (await extend(300)).status === 400);
  check('a doctor cannot change the length here', (await extend(40, {}, doctor)).status === 403);
  await prisma.appointment.update({ where: { id: first.id }, data: { status: 'CANCELLED' } });
  check('a cancelled visit cannot be extended', (await extend(40)).status === 400);

  console.log('--- uploads, scheduled job, error text');
  const upload = async (bytes, name, type) => {
    const form = new FormData();
    form.append('file', new Blob([bytes], { type }), name);
    const r = await fetch(API + '/api/upload', { method: 'POST', headers: { Cookie: `session=${admin}` }, body: form });
    return { status: r.status, json: await r.json() };
  };
  res = await upload('<script>alert(1)</script>', 'evil.html', 'image/png');
  check('a page posing as an image is refused', res.status === 400, res);
  res = await upload(Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'photo.html', 'image/png');
  check('a saved image is named by its content', res.status === 200 && /\/\d+-[0-9a-f]{12}\.png$/.test(res.json.url), res);
  if (res.json.url) require('fs').rmSync(path.join(FE, 'public', res.json.url), { force: true });
  const cron = async (query, headers) => (await fetch(API + '/api/cron/mark-missed' + query, { headers })).status;
  const secret = process.env.CRON_SECRET;
  if (secret) check('the job secret works in a header only', (await cron(`?secret=${encodeURIComponent(secret)}`)) === 401 && (await cron('', { Authorization: `Bearer ${secret}` })) === 200);
  else console.log('SKIP job secret check: CRON_SECRET is not set');
  const { safeMessage } = require(FE + '/lib/safeError.ts');
  const dbError = await prisma.user.findUnique({ where: { nope: 1 } }).catch((e) => e);
  const quiet = console.error; console.error = () => {};
  const shown = [safeMessage(dbError, 'x'), safeMessage(Object.assign(new Error('ENOENT /srv/secret'), { code: 'ENOENT' }), 'x'), safeMessage(new TypeError('reading id of undefined'), 'x')];
  console.error = quiet;
  check('database, file and code errors are not shown', shown.join() === 'x,x,x', shown);
  check('messages the app wrote still are', safeMessage(new Error('File not found.'), 'x') === 'File not found.');

  console.log('--- appointment rules');
  {
    const walkIn = async (date, extra = {}) => api('/api/admin/walk-in', 'POST', { patientId: (await patient()).id, treatmentId: treatment.id, doctorId: doc.id, date, time: '14:00', ...extra }, staff);
    res = await walkIn('2026-03-02');
    check('a past time cannot be booked', res.status === 400 && /already passed/.test(res.json.error), res);
    const soon = new Date(Date.now() + 14 * 86400000);
    if (soon.getUTCDay() === 0) soon.setUTCDate(soon.getUTCDate() + 1);
    const day = soon.toISOString().slice(0, 10);
    const holiday = await prisma.clinicHoliday.create({ data: { title: 'Test Holiday', startDate: new Date(`${day}T00:00:00+05:00`), endDate: new Date(`${day}T23:59:00+05:00`), isActive: true } });
    res = await walkIn(day);
    check('a holiday cannot be booked', res.status === 400 && /Test Holiday/.test(res.json.error), res);
    const open = await visit(await patient(), { startTime: new Date('2031-04-07T09:00:00Z'), endTime: new Date('2031-04-07T09:10:00Z') });
    res = await api(`/api/appointments/${open.id}/reschedule`, 'PATCH', { date: day, time: '14:00' }, staff);
    check('a visit cannot be moved onto a holiday', res.status === 400 && /Test Holiday/.test(res.json.error), res);
    await prisma.clinicHoliday.delete({ where: { id: holiday.id } });

    const status = (id, value, token = staff) => api(`/api/appointments/${id}/status`, 'PATCH', { status: value }, token);
    res = await status(open.id, 'Not_Visited');
    check('a later visit cannot be marked missed', res.status === 400, res);
    res = await status(open.id, 'COMPLETED');
    check('the desk cannot complete a later visit', res.status === 400, res);
    session = doctor;
    const doctorRoute = require(FE + '/app/api/doctor/appointments/[id]/status/route.ts');
    const early = await doctorRoute.PATCH(new Request('http://x/api', { method: 'PATCH', body: JSON.stringify({ status: 'COMPLETED' }) }), { params: Promise.resolve({ id: open.id }) });
    check('a doctor cannot complete a later visit', early.status === 400, early.status);
    session = staff;

    const done = await visit(await patient(), { status: 'COMPLETED' });
    res = await api(`/api/appointments/${done.id}/reschedule`, 'PATCH', { cancel: true }, staff);
    check('a finished visit cannot be cancelled', res.status === 400, res);
    res = await api(`/api/appointments/${done.id}/reschedule`, 'PATCH', { date: day, time: '15:00' }, staff);
    check('a finished visit cannot be moved', res.status === 400, res);

    const gone = await patient();
    const missed = await visit(gone, { status: 'CONFIRMED' });
    res = await status(missed.id, 'Not_Visited');
    const count = async () => (await prisma.user.findUnique({ where: { id: gone.id } })).noShowCount;
    check('a confirmed visit can be marked missed', res.status === 200 && (await count()) === 1, res);
    res = await status(missed.id, 'SCHEDULED');
    check('a missed mark can be undone', res.status === 200 && (await count()) === 0, res);
  }

  console.log('--- buttons that used to do nothing');
  {
    session = staff;
    const call = async (file, id) => { const r = await require(`${FE}/app/api/${file}/route.ts`).POST(new Request('http://x/api', { method: 'POST' }), { params: Promise.resolve({ id }) }); return { status: r.status, json: await r.json() }; };
    const entry = await prisma.waitlistEntry.create({ data: { patientName: 'Wait Patient', patientPhone: '03001234567', preferredDate: new Date('2031-05-05T07:00:00Z') } });
    const logs = await prisma.notificationLog.count();
    let w = await call('waitlist/[id]', entry.id);
    check('waitlist notify gives a chat link and claims no send', w.status === 200 && w.json.whatsappUrl.startsWith('https://wa.me/923001234567?text=') && w.json.entry.status === 'NOTIFIED' && (await prisma.notificationLog.count()) === logs, w);
    session = admin;
    const booked = await visit(await patient(), { startTime: new Date('2031-05-06T06:00:00Z'), endTime: new Date('2031-05-06T06:10:00Z') });
    const log = (channel, templateKey, appointmentId) => prisma.notificationLog.create({ data: { appointmentId, channel, templateKey, recipient: 'someone@moneytest.invalid', status: 'FAILED' } });
    w = await call('notifications/logs/[id]/retry', (await log('WHATSAPP', 'appointment_reminder')).id);
    check('a WhatsApp row cannot be retried', w.status === 400 && /no longer sent/.test(w.json.error), w);
    w = await call('notifications/logs/[id]/retry', (await log('EMAIL', 'contact_inquiry')).id);
    check('a website inquiry is not resent as a booking email', w.status === 400, w);
    w = await call('notifications/logs/[id]/retry', (await log('EMAIL', 'appointment_reminder', booked.id)).id);
    check('a retried reminder carries the visit date and time', w.status === 200 && w.json.log.messagePreview.includes('6 May') && /11:00/.test(w.json.log.messagePreview), w);
    session = staff;
    const billed = await visit(await patient(), { startTime: new Date(Date.now() - 3600000), endTime: new Date(Date.now() - 3000000) });
    await checkout(billed.id, 4000);
    const { getVisitReceiptSource } = require(FE + '/app/actions/receipt.ts');
    const slip = buildAppointmentReceiptData(await getVisitReceiptSource(billed.id));
    check('the dashboard receipt shows the saved payment', slip.amountPaid === 4000 && slip.payments.reduce((s, x) => s + x.amount, 0) === 4000 && slip.remainingBalance === 6000, slip);
    session = doctor;
    check('a doctor cannot load a receipt', (await getVisitReceiptSource(billed.id)) === null);
    session = staff;
  }

  console.log('--- long cases with money owed');
  {
    session = staff;
    const braces = await prisma.treatment.create({ data: { name: 'Money Braces', price: 150000, durationMin: 30, isMultiSession: true } });
    const today = require(FE + '/lib/timezone.ts').getKarachiTodayStr();
    let hour = 9;
    const book = async (p, treatmentId) => {
      const r = await api('/api/admin/walk-in', 'POST', { patientId: p.id, treatmentId, doctorId: doc.id, date: today, time: `${String(++hour).padStart(2, '0')}:00`, isEmergency: true });
      if (r.status >= 300) throw new Error(JSON.stringify(r.json));
      return prisma.appointment.findFirst({ where: { patientId: p.id }, orderBy: { createdAt: 'desc' } });
    };
    const plansOf = (p) => prisma.patientTreatment.findMany({ where: { patientId: p.id }, include: { payments: true } });
    const paid = (plan) => plan.payments.reduce((sum, x) => sum + x.amount, 0);
    let p = await patient(), a = await book(p, braces.id);
    await checkout(a.id, 30000, { billedPrice: 150000, packageCost: 150000, caseOutcome: 'ONGOING' });
    a = await book(p, braces.id);
    await checkout(a.id, 5000, { billedPrice: 150000, caseOutcome: 'COMPLETED' });
    let r = await api(`/api/patients/${p.id}/history`, 'GET');
    check('the front desk still sees a closed case that owes money', r.json.plans[0].clinicalStatus === 'COMPLETED' && r.json.plans[0].takesFurtherVisits === true, r.json.plans);
    a = await book(p, braces.id);
    check('the next visit is not charged again', a.price === 0 && Boolean(a.patientTreatmentId), a);
    r = await checkout(a.id, 10000, { billedPrice: 150000, caseOutcome: 'ONGOING' });
    let plans = await plansOf(p);
    check('it pays off the same plan', r.success && plans.length === 1 && paid(plans[0]) === 45000 && (await owed(p)).join() === 'Care plan:105000', { r: r.error, plans, owed: await owed(p) });
    a = await book(p, braces.id);
    await checkout(a.id, 105000, { billedPrice: 150000, caseOutcome: 'COMPLETED' });
    a = await book(p, braces.id);
    check('a paid and closed case is not reused', a.price === 150000 && !a.patientTreatmentId, a);
    p = await patient(); a = await book(p, treatment.id);
    await checkout(a.id, 4000, { caseOutcome: 'COMPLETED' });
    a = await book(p, treatment.id);
    check('a repeat of a one-visit treatment is charged even if the last one is unpaid', a.price === 10000 && !a.patientTreatmentId, a);
  }

  console.log('--- front desk registration');
  {
    session = staff;
    const today = require(FE + '/lib/timezone.ts').getKarachiTodayStr();
    const year = Number(today.slice(0, 4));
    const number = '03215550123';
    let hour = 9;
    const register = (fullName, age, cnic) => api('/api/admin/walk-in', 'POST', { phone: number, fullName, age, cnic, treatmentId: treatment.id, doctorId: doc.id, date: today, time: `${String(++hour).padStart(2, '0')}:30`, isEmergency: true });
    const family = () => prisma.user.findMany({ where: { phone: '+923215550123', role: 'PATIENT' }, orderBy: { createdAt: 'asc' } });
    let r = await register('Family One', 40, '35202-1234567-1');
    let rows = await family();
    check('age and CNIC are kept', r.status === 201 && rows[0].cnic === '3520212345671' && rows[0].dateOfBirth.getUTCFullYear() === year - 40, { r: r.json.error, rows });
    r = await register('Family Two', 8);
    rows = await family();
    check('a relative on the same number keeps it, and the desk is told', r.status === 201 && rows.length === 2 && r.json.sharedPhoneWith.join() === 'Family One', { r: r.json, rows: rows.length });
    r = await register('family two', 8);
    check('the same name on that number is the same person', r.status === 201 && (await family()).length === 2, r.json);
    r = await api('/api/admin/walk-in/search?q=' + number, 'GET');
    check('searching the number finds the whole family', r.json.total === 2, r.json.total);
    r = await api('/api/admin/walk-in/search?q=35202-1234567-1', 'GET');
    check('a patient can be found by CNIC', r.json.total === 1, r.json.total);
    r = await register('Bad Card', 30, '123');
    check('a short CNIC is refused', r.status === 400, r.status);
    const { registerNewPatient: registerPatient } = require(FE + '/app/actions/patients.ts');
    let made = await registerPatient({ name: 'Family Three', phone: number });
    check('a relative can be added from the patient directory', made.success && made.sharedPhoneWith.length === 2, made.error);
    made = await registerPatient({ name: 'Family One', phone: number });
    check('the same person is not added twice', !made.success && /already registered/.test(made.error), made);
  }

  console.log('--- receipts');
  const receipt = (totalCost) => buildAppointmentReceiptData({ id: 'x', startTime: new Date().toISOString(), price: 4000, discount: 400, patient: { name: 'x' }, treatment: { name: 'x', price: 4000 }, patientTreatment: { totalCost, totalSessions: 1, payments: [{ amount: 2000 }] } });
  let slip = receipt(3600);
  check('receipt takes a discount off once', slip.treatmentPrice === 4000 && slip.discount === 400 && slip.remainingBalance === 1600, slip);
  slip = receipt(9000);
  check('receipt total follows a package cost', slip.treatmentPrice - slip.discount === 9000 && slip.remainingBalance === 7000, slip);

  console.log('--- closed day');
  const today = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()) + 'T00:00:00.000Z');
  await prisma.dailyClosing.create({ data: { closingDate: today, status: 'APPROVED' } }).then(async () => {
    r = await api(`/api/patient-treatments/${planId}/payments`, 'POST', { amount: 100, method: 'CASH' });
    check('no installments on an approved day', r.status === 409, r);
  }).catch((e) => console.log('SKIP closed-day check:', e.message.split('\n').pop()));

  console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
