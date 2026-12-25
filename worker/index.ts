import { closeDb } from '../db/client';
import { tick } from '../lib/jobs';

const interval = Number(process.env.WORKER_INTERVAL_MS ?? 5000);
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { stopping = true; });

console.log(`Tiến trình nền đang chạy, chu kỳ ${interval}ms. Ctrl+C để dừng.`);
while (!stopping) {
  try { await tick(); } catch (e) { console.error(new Date().toISOString(), 'Lỗi tiến trình nền:', (e as Error).message); }
  await new Promise((r) => setTimeout(r, interval));
}
await closeDb();
