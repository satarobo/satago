import { eq } from 'drizzle-orm';
import { closeDb, db, reserveConnection } from '../db/client';
import { contentPlan } from '../db/schema';
import { approvePlan, pickKeywords, WRITER, writeArticle } from '../lib/growth/writer';
import { vnClock, vnDay } from '../lib/growth/time';
import { setSetting } from '../lib/settings';

// Viết và đăng ngay N bài bằng Claude Code trên máy. Dùng: npm run write:now -- 3
const n = Number(process.argv[2] ?? 3);
// Cùng khoá với tiến trình nền để không viết trùng.
const lock = await reserveConnection();
const [{ ok }] = await lock<{ ok: boolean }[]>`select pg_try_advisory_lock(720250) as ok`;
if (!ok) { console.error('Tiến trình nền đang chạy, không viết song song. Dừng nó trước.'); process.exit(1); }
await setSetting('ai_provider_mode', 'cli');
await setSetting('autopilot', true);
let done = 0;
for (const k of await pickKeywords(n * 2)) {
  if (done >= n) break;
  const [plan] = await db.insert(contentPlan).values({ day: vnDay(), slot: vnClock(), keyword: k.term, publishAt: new Date() }).returning();
  console.log(new Date().toISOString(), 'Đang viết:', k.term);
  try {
    await writeArticle(plan.id);
    await approvePlan(WRITER, plan.id);
  } catch (e) { console.error('Lỗi:', (e as Error).message); await db.update(contentPlan).set({ status: 'held', notes: [(e as Error).message] }).where(eq(contentPlan.id, plan.id)); }
  const [p] = await db.select().from(contentPlan).where(eq(contentPlan.id, plan.id));
  console.log(p.status, p.score, p.title, JSON.stringify(p.notes));
  if (p.status === 'published') done++;
}
console.log(`Đã đăng ${done}/${n} bài.`);
lock.release();
await closeDb();
