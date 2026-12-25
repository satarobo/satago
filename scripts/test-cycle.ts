import { eq, and } from 'drizzle-orm';
import { closeDb, db } from '../db/client';
import { events, experiments, findings, users } from '../db/schema';
import { analyze, applyExperiment, measureExperiment, propose } from '../lib/feedback/loop';
import { addDays, day, saveMetrics } from '../lib/metrics';
import type { Actor } from '../lib/rbac';

/**
 * Chạy trọn một vòng Thu thập → Phân tích → Nhận diện → Đề xuất → Thử → Đo → Học → Cải tiến
 * trên DỮ LIỆU KIỂM THỬ (origin = test), chỉ đụng nội dung mẫu. Không phải kết quả thật.
 */
export async function testCycle(actor: Actor) {
  const now = new Date();
  const start = addDays(now, -20);
  const paths = ['/kien-thuc/giao-duc-trai-nghiem-la-gi', '/kien-thuc/stem-ngoai-lop-hoc'];
  const rows = (from: Date, days: number, path: string, impressions: number, clicks: number) =>
    Array.from({ length: days }, (_, i) => ({ day: day(addDays(from, i)), path, query: `truy vấn thử ${path.split('/').pop()}`, impressions, clicks, position: 6 }));
  // 1. Thu thập: số liệu "trước" giống nhau cho cả hai trang.
  for (const p of paths) await saveMetrics(rows(addDays(start, -20), 20, p, 100, 1), 'test', 'test');
  // 2–3. Phân tích và nhận diện.
  await analyze('test', start);
  const ids: string[] = [];
  for (const p of paths) {
    const [f] = await db.select().from(findings).where(and(eq(findings.key, `low_ctr:${p}`), eq(findings.origin, 'test')));
    const exp = await propose(actor, f.id, start); // 4. Đề xuất
    await applyExperiment(actor, exp.id, start); // 5. Thử (người duyệt)
    ids.push(exp.id);
  }
  // 6. Đo: trang đầu tốt lên, trang sau kém đi.
  await saveMetrics(rows(addDays(start, 1), 19, paths[0], 100, 3), 'test', 'test');
  await saveMetrics(rows(addDays(start, 1), 19, paths[1], 100, 0), 'test', 'test');
  await db.insert(events).values({ name: 'page_view', path: paths[0], origin: 'test', channel: 'organic', sessionId: 'kiem-thu' });
  const outcomes: string[] = [];
  for (const id of ids) outcomes.push((await measureExperiment(actor, id, now)).verdict); // 7–8. Học và cải tiến
  const done = await db.select().from(experiments);
  return { outcomes, experiments: done.filter((e) => ids.includes(e.id)).map((e) => ({ path: e.path, status: e.status, result: e.result })) };
}

if (process.argv[1]?.endsWith('test-cycle.ts')) {
  const [owner] = await db.select().from(users).where(eq(users.role, 'owner'));
  console.log(JSON.stringify(await testCycle({ id: owner.id, name: owner.name, role: 'owner' }), null, 2));
  await closeDb();
}
