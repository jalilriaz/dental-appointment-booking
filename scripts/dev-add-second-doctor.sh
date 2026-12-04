#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
source "$HOME/elitedental-dev-env/backend.env"
CLEAN_URL="${DATABASE_URL%%\?*}"
if [[ "$CLEAN_URL" =~ /elitedental$ ]]; then
  echo "REFUSED: DATABASE_URL targets live 'elitedental' ($CLEAN_URL)" >&2
  exit 1
fi
(cd "$ROOT/backend" && DATABASE_URL="$DATABASE_URL" npx tsx -e "
import bcrypt from 'bcryptjs';
import prisma from './src/lib/prisma';
async function run() {
  const hash = await bcrypt.hash('Doctor123!', 10);
  const user = await prisma.user.upsert({
    where: { email: 'dr.kashif@elitedental.dev' },
    create: { email: 'dr.kashif@elitedental.dev', name: 'Dr. Kashif', password: hash, role: 'DOCTOR', roles: ['DOCTOR'], isActive: true },
    update: { isActive: true, deletedAt: null },
  });
  const doc = await prisma.doctor.upsert({
    where: { id: 'doc-kashif-dev' },
    create: { id: 'doc-kashif-dev', userId: user.id, name: 'Dr. Kashif', role: 'Associate Dentist', pmdcReg: 'PMDC-DEV-02', qualifications: 'BDS', experience: '6 Years', specialty: 'Endodontics', operatory: 'Chair 2', schedule: 'Mon-Sat: 10:00 AM - 4:00 PM', workDayStart: '10:00', workDayEnd: '16:00', image: '/doctor-placeholder.webp', isActive: true, acceptingBookings: true },
    update: { isActive: true, acceptingBookings: true },
  });
  const trs = await prisma.treatment.findMany({ where: { isActive: true, deletedAt: null }, take: 5, select: { id: true } });
  for (const t of trs) {
    await prisma.doctorTreatment.upsert({ where: { doctorId_treatmentId: { doctorId: doc.id, treatmentId: t.id } }, create: { doctorId: doc.id, treatmentId: t.id }, update: {} });
  }
  console.log('DEV_SECOND_DOCTOR_ADDED:', { doctorId: doc.id, email: user.email, treatmentsLinked: trs.length });
}
run();
")
