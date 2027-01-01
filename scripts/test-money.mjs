#!/usr/bin/env node
/**
 * pnpm test:money
 *
 * Copies the schema (no rows) of the database in backend/.env into <name>_moneytest,
 * starts a backend against it on a spare port with email and calendar switched off,
 * runs frontend/tests/money/scenarios.cjs, then drops the database.
 * Needs psql, pg_dump and permission to create databases. Local use only.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = (dir) => parseEnv(readFileSync(path.join(root, dir, '.env'), 'utf8'));
const backendEnv = env('backend');

const source = new URL(backendEnv.DATABASE_URL);
const host = source.searchParams.get('host') || source.hostname;
if (!['localhost', '127.0.0.1', '[::1]'].includes(source.hostname) && !host.startsWith('/')) {
    console.error('Refusing to run: DATABASE_URL does not point at a local server.');
    process.exit(1);
}
const sourceName = source.pathname.slice(1);
const testName = `${sourceName}_moneytest`;
const testUrl = new URL(source);
testUrl.pathname = `/${testName}`;

const pg = {
    ...process.env,
    PGHOST: host,
    PGPORT: source.port || '5432',
    PGUSER: decodeURIComponent(source.username),
    ...(source.password ? { PGPASSWORD: decodeURIComponent(source.password) } : {}),
};

function run(command, args, input) {
    const result = spawnSync(command, args, { env: pg, input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr || result.error?.message}`);
    return result.stdout;
}
const dropTestDatabase = () => run('psql', ['-d', 'postgres', '-qc', `DROP DATABASE IF EXISTS "${testName}" WITH (FORCE)`]);

const port = process.env.MONEY_TEST_PORT || '4100';
const api = `http://localhost:${port}`;
const testEnv = {
    DATABASE_URL: testUrl.href,
    SMTP_USER: '',
    SMTP_PASS: '',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    CRON_SECRET: 'money-test-job-secret',
};

let server;
let status = 1;
try {
    dropTestDatabase();
    run('psql', ['-d', 'postgres', '-qc', `CREATE DATABASE "${testName}"`]);
    run('psql', ['-d', testName, '-q', '-v', 'ON_ERROR_STOP=1'], run('pg_dump', ['--schema-only', '--no-owner', sourceName]));

    if (await fetch(`${api}/health`).catch(() => null)) throw new Error(`Port ${port} is in use. Set MONEY_TEST_PORT.`);
    server = spawn('node_modules/.bin/tsx', ['src/index.ts'], {
        cwd: path.join(root, 'backend'),
        env: { ...process.env, ...testEnv, PORT: port },
        stdio: 'ignore',
        detached: true,
    });
    for (let attempt = 0; ; attempt++) {
        if ((await fetch(`${api}/health`).catch(() => null))?.ok) break;
        if (attempt > 60) throw new Error('The test backend did not start.');
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    const result = spawnSync('node_modules/.bin/tsx', ['--tsconfig', 'tsconfig.json', 'tests/money/scenarios.cjs'], {
        cwd: path.join(root, 'frontend'),
        env: { ...process.env, ...env('frontend'), ...testEnv, NEXT_PUBLIC_API_URL: api },
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
        timeout: 300_000,
    });
    // Refused writes are expected and log stack traces, so show only the results
    const lines = `${result.stdout}${result.stderr}`.split('\n');
    console.log(lines.filter((line) => /^(PASS|FAIL|SKIP|---|ALL)|FAILED$/.test(line)).join('\n'));
    status = result.status ?? 1;
    if (status !== 0 && !lines.some((line) => /FAILED$/.test(line))) console.error(lines.slice(-30).join('\n'));
} catch (error) {
    console.error(error.message);
} finally {
    // tsx runs the app in a child process, so stop the whole group this script started
    if (server?.pid) process.kill(-server.pid);
    dropTestDatabase();
}
process.exit(status);
