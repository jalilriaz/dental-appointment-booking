# Doctor Revenue Attribution Rules

## 1. Attribution Rules
1. **Appointment Payments**: Attributed to the appointment's doctor at the time the payment is recorded, stored as a snapshot on `Payment.doctorId` (additive nullable column, backfilled from `Appointment.doctorId` / `PatientTreatment.doctorId`). Changing an appointment's doctor later does **not** rewrite past revenue.
2. **Treatment-Plan Installments**: Recorded without an appointment → attributed to `PatientTreatment.doctorId` (and snapshotted onto `Payment.doctorId`).
3. **Refunds**: `Payment` rows with `type = 'REFUND'` inherit `originalPayment.doctorId` and subtract from that doctor's net revenue.
4. **Unassigned Payments**: Payments with no `Appointment.doctorId` and no `PatientTreatment.doctorId` (`Payment.doctorId IS NULL`) are labeled **"Unassigned"** — included in **All Doctors** totals and excluded from any single doctor's filter.
5. **Discounts**: Follow the appointment/payment they reduce (net collected = `amountPaid`, already net of discount).
6. **Expenses, Lab Fees, & Daily Closing**: Clinic-wide only; never split by doctor.
7. **Single-Doctor Guarantee**: With one bookable doctor, all totals equal today's numbers.

## 2. Planned Migration & Rollback (Not Yet Applied)
- **Migration**: `ALTER TABLE "Payment" ADD COLUMN "doctorId" TEXT;` + FK to `"Doctor"("id") ON DELETE SET NULL` + index `Payment_doctorId_idx` + backfill from `PatientTreatment.doctorId` / `Appointment.doctorId`.
- **Rollback**: `ALTER TABLE "Payment" DROP COLUMN IF EXISTS "doctorId";`

## 3. Worked Example (PKR)
- **Dr. A**: Consultation `2,000` (paid) + Plan Installment #1 `10,000` − Partial Refund `1,500` = **`10,500`** (stays Dr. A even if a future session is reassigned to Dr. B).
- **Dr. B**: Plan Installment #2 `10,000` = **`10,000`**.
- **Unassigned**: Desk credit `500` = **`500`**.
- **Check**: `Dr. A (10,500) + Dr. B (10,000) + Unassigned (500) = 21,000` = **All Doctors Total (`21,000`)**.
