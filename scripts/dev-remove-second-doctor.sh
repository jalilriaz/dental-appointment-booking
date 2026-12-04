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
import prisma from './src/lib/prisma';
async function run() {
  await prisma.appointment.deleteMany({ where: { doctorId: 'doc-kashif-dev' } });
  await prisma.doctor.deleteMany({ where: { id: 'doc-kashif-dev' } });
  await prisma.user.deleteMany({ where: { email: 'dr.kashif@elitedental.dev' } });
  console.log('DEV_SECOND_DOCTOR_REMOVED');
}
run();
")
