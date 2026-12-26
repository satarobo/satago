import { closeDb, reserveConnection } from '../db/client';
import { growthTick, recover } from '../lib/growth/scheduler';
import { tick } from '../lib/jobs';
import { setSetting } from '../lib/settings';
import { poll, send, telegramApi } from '../lib/telegram/bot';
import { notifyNewLeads } from '../lib/telegram/leads';

const interval = Number(process.env.WORKER_INTERVAL_MS ?? 5000);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { if (stopping) process.exit(0); stopping = true; setTimeout(() => process.exit(0), 3000).unref(); });

// Chỉ một tiến trình nền được chạy, nếu không sẽ viết và gửi báo cáo trùng.
const lock = await reserveConnection();
const [{ ok }] = await lock<{ ok: boolean }[]>`select pg_try_advisory_lock(720250) as ok`;
if (!ok) { console.error('Đã có một tiến trình nền khác đang chạy.'); process.exit(1); }
await recover();

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function loop(name: string, pause: number, fn: () => Promise<unknown>) {
  while (!stopping) {
    try { await fn(); } catch (e) { console.error(new Date().toISOString(), `Lỗi ${name}:`, (e as Error).message); await wait(15_000); }
    await wait(pause);
  }
}

console.log(`Tiến trình nền đang chạy, chu kỳ ${interval}ms. Ctrl+C để dừng.`);
// GROWTH=off (dùng cho kiểm thử): chỉ chạy hàng đợi, không gọi mạng, không Telegram.
const growth = process.env.GROWTH !== 'off';
// TELEGRAM=on: vẫn báo khách mới và nhận lệnh dù agent tăng trưởng đang tắt.
const telegram = growth || process.env.TELEGRAM === 'on';
await Promise.all([
  loop('hàng đợi', interval, async () => { await setSetting('worker_heartbeat', Date.now()); await tick(); }),
  growth && loop('tăng trưởng', 30_000, () => { const api = telegramApi(); return growthTick({ send: (t) => send(api, t) }); }),
  telegram && loop('báo khách mới', 10_000, () => notifyNewLeads(telegramApi())),
  telegram && loop('telegram', 1000, async () => { const api = telegramApi(); if (api) await poll(api); else await wait(30_000); }),
]);
lock.release();
await closeDb();
