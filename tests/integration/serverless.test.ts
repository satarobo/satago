import { eq, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { closeDb, connectionOptions, db } from '@/db/client';
import { leadActivities, users } from '@/db/schema';
import { GET as tickRoute } from '@/app/api/cron/tick/route';
import { readAsset, saveAsset } from '@/lib/assets';
import { rateLimit } from '@/lib/guard';
import { createLead } from '@/lib/leads';
import { setSetting } from '@/lib/settings';
import { ensureWebhook, receive, type Api } from '@/lib/telegram/bot';
import { notifyNewLeads } from '@/lib/telegram/leads';
import { runMigrations } from '../../scripts/migrate';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago_test';
const sent: any[] = [];
const api: Api = async (method, body) => { await new Promise((r) => setTimeout(r, 50)); sent.push({ method, body }); return {}; };
const lead = (n: number) => createLead({ role: 'parent', name: 'Khách thử', phone: `09000000${10 + n}`, need: 'Kiểm thử báo khách', consent: true, policyVersion: '1.0' }, `serverless-${n}-abc`);

beforeAll(async () => {
  await runMigrations();
  await db.execute(sql`drop schema public cascade`); await db.execute(sql`create schema public`); await db.execute(sql`drop schema if exists drizzle cascade`);
  await runMigrations();
  await setSetting('telegram_chat', 7);
}, 60_000);
beforeEach(() => { sent.length = 0; });
afterAll(async () => { vi.unstubAllEnvs(); await closeDb(); });

it('giới hạn tần suất đếm đúng khi nhiều yêu cầu tới cùng lúc', async () => {
  const r = await Promise.allSettled(Array.from({ length: 20 }, () => rateLimit('k', 6, 3600_000)));
  expect(r.filter((x) => x.status === 'fulfilled').length).toBe(6);
  await expect(rateLimit('khác', 6, 3600_000)).resolves.toBeUndefined();
});
it('nhiều lượt chạy cùng lúc vẫn báo mỗi khách đúng một lần, không kẹt kết nối', async () => {
  for (let i = 0; i < 6; i++) await lead(i);
  await Promise.all(Array.from({ length: 12 }, () => notifyNewLeads(api)));
  expect(sent.length).toBe(6);
  expect((await db.select().from(leadActivities).where(eq(leadActivities.type, 'telegram'))).length).toBe(6);
}, 30_000);
it('Telegram gửi lại cùng một cập nhật thì lệnh chỉ chạy một lần', async () => {
  const update = { update_id: 100, message: { chat: { id: 7, type: 'private' }, text: '/tamdung' } };
  await Promise.all([receive(api, update), receive(api, update), receive(api, update)]);
  await receive(api, { ...update, update_id: 99 });
  expect(sent.length).toBe(1);
  await receive(api, { ...update, update_id: 101 });
  expect(sent.length).toBe(2);
});
it('ảnh tải lên đọc lại đúng từng byte', async () => {
  const [u] = await db.insert(users).values({ email: 'a@b.c', name: 'A', role: 'owner', passwordHash: 'x' }).returning();
  const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(200_000)]);
  const row = await saveAsset({ id: u.id, name: 'A', role: 'owner' }, new File([bytes], 'a.png'), { alt: 'ảnh', rightsStatus: 'owned', licenseNote: '' });
  expect((await readAsset(row.id))!.bytes.equals(bytes)).toBe(true);
});
it('đường chạy việc nền từ chối khi thiếu hoặc sai mã', async () => {
  const call = (auth?: string) => tickRoute(new Request('http://x/api/cron/tick', { headers: auth ? { authorization: auth } : {} }));
  vi.stubEnv('CRON_SECRET', '');
  expect((await call('Bearer ')).status).toBe(401);
  vi.stubEnv('CRON_SECRET', 'a'.repeat(32));
  expect((await call()).status).toBe(401);
  expect((await call('Bearer sai')).status).toBe(401);
  expect((await call(`Bearer ${'a'.repeat(32)}`)).status).toBe(200);
});
it('cổng gộp kết nối của Supabase tắt prepared statement và bật mã hoá', () => {
  expect(connectionOptions('postgres://u:p@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres')).toMatchObject({ prepare: false, ssl: 'require', max_pipeline: 1 });
  expect(connectionOptions('postgres://satago@127.0.0.1:5436/satago')).not.toHaveProperty('ssl');
});
it('vai trò công khai của Supabase không đọc được bảng nào sau khi chạy migration', async () => {
  await db.execute(sql`do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end $$`);
  await db.execute(sql`grant all on all tables in schema public to anon`);
  await runMigrations();
  const rows = await db.execute(sql`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('anon', c.oid, 'select')`);
  expect(rows.length).toBe(0);
});
it('chỉ đăng ký địa chỉ nhận lệnh Telegram khi có thay đổi', async () => {
  expect(await ensureWebhook(api, 's'.repeat(32), 't1')).toBe(true);
  expect(await ensureWebhook(api, 's'.repeat(32), 't1')).toBe(false);
  expect(await ensureWebhook(api, 's'.repeat(32), 't2')).toBe(true);
  expect(sent.map((x) => x.method)).toEqual(['setWebhook', 'setWebhook']);
});
