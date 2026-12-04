# Doctor Revenue Attribution Rules

1. **Appointments & Direct Payments**: Attributed to `Appointment.doctorId`.
2. **Treatment Plan Installments**: Attributed to `PatientTreatment.doctorId` (and falls back to the session's `Appointment.doctorId` when linked).
3. **Refunds**: `Payment` rows with `type = 'REFUND'` are attributed to the same `PatientTreatment.doctorId` as the original payment and subtracted from that doctor's net revenue.
4. **Unattributed Desk Payments**: Any payment with no `doctorId` on its `PatientTreatment` or `Appointment` is included in **All Doctors** totals and excluded from individual doctor filters so per-doctor + unattributed = clinic total.
5. **Expenses**: Clinic-wide (not attributed to individual doctors). When a doctor filter is active, expenses remain clinic-wide.
