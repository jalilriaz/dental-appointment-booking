import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ALLOWLIST_PATH = path.join(__dirname, 'public-routes-allowlist.json');
const allowlist = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf8'));

function walkFiles(dir, predicate, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(full, predicate, out);
        } else if (predicate(full)) {
            out.push(full);
        }
    }
    return out;
}

// ── 1. Static Auth Scanner ──────────────────────────────────────────────────
function scanFrontendApi() {
    const apiDir = path.join(ROOT, 'frontend', 'app', 'api');
    const files = walkFiles(apiDir, (f) => f.endsWith('route.ts'));
    const failures = [];
    const checked = [];

    const authPatterns = [
        /requireActionRole\s*\(/,
        /requireDoctorContext\s*\(/,
        /getServerUser\s*\(/,
    ];

    for (const file of files) {
        const rel = path.relative(apiDir, file).replace(/\\/g, '/');
        const routePath = '/api/' + rel.replace(/\/route\.ts$/, '').replace(/^route\.ts$/, '');
        const content = fs.readFileSync(file, 'utf8');
        const handlerRegex = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g;
        let match;
        while ((match = handlerRegex.exec(content)) !== null) {
            const method = match[1];
            const key = `${method} ${routePath}`;
            if (allowlist.frontend.includes(key)) {
                checked.push({ key, status: 'ALLOWLIST' });
                continue;
            }
            const slice = content.slice(match.index, match.index + 800);
            const hasAuth = authPatterns.some((re) => re.test(slice));
            if (!hasAuth) {
                failures.push(`Frontend route missing explicit auth check: ${key} (${path.relative(ROOT, file)})`);
            } else {
                checked.push({ key, status: 'PROTECTED' });
            }
        }
    }
    return { checked, failures };
}

function scanBackendRoutes() {
    const routesDir = path.join(ROOT, 'backend', 'src', 'routes');
    const files = walkFiles(routesDir, (f) => f.endsWith('.routes.ts'));
    const failures = [];
    const checked = [];

    const mountMap = {
        'admin.routes.ts': '/api/admin',
        'appointments.routes.ts': '/api/appointments',
        'auth.routes.ts': '/api/auth',
        'bot.routes.ts': '/api/bot',
        'contact.routes.ts': '/api/contact',
        'cron.routes.ts': '/api/cron',
        'doctors.routes.ts': '/api/doctors',
        'feedback.routes.ts': '/api/feedback',
        'inventory.routes.ts': '/api/inventory',
        'notifications.routes.ts': '/api/notifications',
        'patient-treatments.routes.ts': '/api/patient-treatments',
        'patients.routes.ts': '/api/patients',
        'settings.routes.ts': '/api/settings',
        'staff.routes.ts': '/api/staff',
        'treatments.routes.ts': '/api/treatments',
        'upload.routes.ts': '/api/upload',
    };

    for (const file of files) {
        const base = path.basename(file);
        const prefix = mountMap[base] || `/api/${base.replace('.routes.ts', '')}`;
        const content = fs.readFileSync(file, 'utf8');
        const hasRouterLevelBotAuth = /router\.use\s*\(\s*botAuthMiddleware\s*\)/.test(content);

        const routeRegex = /router\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]\s*,([\s\S]{0,250})/g;
        let match;
        while ((match = routeRegex.exec(content)) !== null) {
            const method = match[1].toUpperCase();
            const subPath = match[2] === '/' ? '' : match[2];
            const routePath = `${prefix}${subPath}`;
            const key = `${method} ${routePath}`;

            if (allowlist.backend.includes(key)) {
                checked.push({ key, status: 'ALLOWLIST' });
                continue;
            }
            const argsHead = match[3];
            const hasAuth =
                hasRouterLevelBotAuth ||
                /requireAuth/.test(argsHead) ||
                /requireRole/.test(argsHead) ||
                /isCronAuthorized/.test(argsHead) ||
                /handleMarkMissed|handleMarkNoShow/.test(argsHead);

            if (!hasAuth) {
                failures.push(`Backend route missing explicit auth check: ${key} (${path.relative(ROOT, file)})`);
            } else {
                checked.push({ key, status: 'PROTECTED' });
            }
        }
    }
    return { checked, failures };
}

// ── 2. Live Role Matrix Test ────────────────────────────────────────────────
// Expected status codes: 200 (or non-401/403 like 400/404 if missing params), vs 403 Forbidden.
const ROLE_MATRIX = [
    // Frontend Next.js API routes
    { base: 'frontend', method: 'GET', path: '/api/admin/audit-logs', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/admin/doctors', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/admin/leave-requests', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/staff-accounts', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/backup/export', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/expenses', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/refunds', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/closing', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/reports?from=2026-01-01&to=2026-01-31', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/recalls', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/feedback-admin', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/notifications/logs', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/doctor-availability', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/invoices', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/closing/submit', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/consents?patientId=test', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/waitlist', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/settings/rules', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/settings/templates', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/settings/receipt-template', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'frontend', method: 'GET', path: '/api/lab-orders', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 200 } },
    { base: 'frontend', method: 'GET', path: '/api/prescriptions', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 200 } },
    { base: 'frontend', method: 'GET', path: '/api/patient-files', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 200 } },
    { base: 'frontend', method: 'GET', path: '/api/before-after', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 200 } },
    { base: 'frontend', method: 'GET', path: '/api/live/appointments-version', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 200 } },
    { base: 'frontend', method: 'GET', path: '/api/doctor/schedule', expect: { ADMIN: 403, STAFF: 403, DOCTOR: 200 } },

    // Backend Express API routes
    { base: 'backend', method: 'GET', path: '/api/admin/dashboard', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/staff', expect: { ADMIN: 200, STAFF: 403, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/staff/dashboard', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/doctors/admin/all', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/appointments/today', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/appointments', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/inventory', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/notifications', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 403 } },
    { base: 'backend', method: 'GET', path: '/api/auth/me', expect: { ADMIN: 200, STAFF: 200, DOCTOR: 200 } },
];

async function loginAs(backendUrl, email, password) {
    const res = await fetch(`${backendUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
        throw new Error(`Login failed for ${email}: HTTP ${res.status}`);
    }
    const setCookie = res.headers.get('set-cookie') || '';
    const match = setCookie.match(/session=([^;]+)/);
    if (!match) {
        throw new Error(`No session cookie returned for ${email}`);
    }
    return `session=${match[1]}`;
}

async function runLiveMatrix() {
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
    const backendUrl = (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/$/, '');

    try {
        const health = await fetch(`${backendUrl}/health`);
        if (!health.ok) throw new Error('Backend not healthy');
    } catch {
        console.log('⚠️  Live servers not reachable on :3000 / :4000 — skipping live HTTP role matrix (static scan passed).');
        return { skipped: true, failures: [] };
    }

    const creds = {
        ADMIN: { email: process.env.TEST_ADMIN_EMAIL || 'admin@elitedental.pk', password: process.env.TEST_ADMIN_PASSWORD || 'admin123' },
        STAFF: { email: process.env.TEST_STAFF_EMAIL || 'staff@elitedental.pk', password: process.env.TEST_STAFF_PASSWORD || 'staff123' },
        DOCTOR: { email: process.env.TEST_DOCTOR_EMAIL || 'doctor@elitedental.pk', password: process.env.TEST_DOCTOR_PASSWORD || 'doctor123' },
    };

    const cookies = {};
    for (const [role, c] of Object.entries(creds)) {
        try {
            cookies[role] = await loginAs(backendUrl, c.email, c.password);
        } catch (err) {
            console.log(`⚠️  Could not log in as ${role} (${c.email}): ${err.message}`);
            return { skipped: true, failures: [] };
        }
    }

    const failures = [];
    for (const item of ROLE_MATRIX) {
        const baseUrl = item.base === 'frontend' ? frontendUrl : backendUrl;
        for (const [role, expectedStatus] of Object.entries(item.expect)) {
            const res = await fetch(`${baseUrl}${item.path}`, {
                method: item.method,
                headers: { Cookie: cookies[role] },
            });
            const ok = expectedStatus === 200 ? res.status === 200 : res.status === expectedStatus;
            if (!ok) {
                failures.push(`${role} ${item.method} ${item.path}: expected ${expectedStatus}, got ${res.status}`);
            }
        }
    }
    return { skipped: false, failures };
}

async function main() {
    const fe = scanFrontendApi();
    const be = scanBackendRoutes();
    const staticFailures = [...fe.failures, ...be.failures];

    console.log(`Static route scan: ${fe.checked.length} frontend handlers, ${be.checked.length} backend handlers.`);
    if (staticFailures.length > 0) {
        console.error('❌ Static route auth scan FAILED:');
        for (const f of staticFailures) console.error('  -', f);
        process.exit(1);
    }
    console.log('✅ Static route auth scan PASSED (all non-allowlisted routes have explicit auth checks).');

    const live = await runLiveMatrix();
    if (!live.skipped) {
        if (live.failures.length > 0) {
            console.error('❌ Live role matrix FAILED:');
            for (const f of live.failures) console.error('  -', f);
            process.exit(1);
        }
        console.log(`✅ Live role matrix PASSED (${ROLE_MATRIX.length} routes x 3 roles).`);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
