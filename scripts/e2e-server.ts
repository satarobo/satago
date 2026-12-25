/** Máy chủ cho kiểm thử trình duyệt: cơ sở dữ liệu riêng *_e2e (xoá và dựng lại mỗi lần), cổng 3601. */
import { spawn } from 'node:child_process';
import { sql } from 'drizzle-orm';

process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago_e2e';
if (!new URL(process.env.DATABASE_URL).pathname.endsWith('_e2e')) throw new Error('Chỉ chạy trên cơ sở dữ liệu có đuôi _e2e');

const { closeDb, db } = await import('../db/client');
const { users } = await import('../db/schema');
const { hashPassword } = await import('../lib/crypto');
const { runMigrations } = await import('./migrate');
const { seed } = await import('./seed');
const { testCycle } = await import('./test-cycle');

await runMigrations();
await db.execute(sql`drop schema public cascade`); await db.execute(sql`create schema public`); await db.execute(sql`drop schema if exists drizzle cascade`);
await runMigrations();
await seed({ accountsFile: false });
// Mật khẩu cố định chỉ tồn tại trong cơ sở dữ liệu kiểm thử.
await db.update(users).set({ passwordHash: hashPassword('Kiem-thu-e2e-123') });
const [owner] = (await db.select().from(users)).filter((u) => u.role === 'owner');
await testCycle({ id: owner.id, name: owner.name, role: 'owner' });
await closeDb();

const env = { ...process.env, GROWTH: 'off', LEAD_RATE_LIMIT: '200', NEXT_TELEMETRY_DISABLED: '1', SITE_URL: 'http://127.0.0.1:3601' };
const children = [
  spawn('node_modules/.bin/tsx', ['worker/index.ts'], { env, stdio: 'inherit' }),
  spawn('node_modules/.bin/next', ['start', '-p', '3601', '-H', '127.0.0.1'], { env, stdio: 'inherit' }),
];
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { children.forEach((c) => c.kill(sig)); process.exit(0); });
