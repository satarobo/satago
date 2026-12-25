import { and, eq } from 'drizzle-orm';
import { GROWTH } from '@/config/growth';
import { db } from '@/db/client';
import { contentPlan } from '@/db/schema';
import { providerMode } from '../ai/provider';
import { getSetting, setSetting } from '../settings';
import { pingIndex } from './indexing';
import { discover, liveHttp, trends, type Http } from './keywords';
import { learn } from './learn';
import { optimize } from './optimize';
import { buildReport } from './report';
import { liveSpy, spy, type SpyHttp } from './spy';
import { vnAt, vnDay } from './time';
import { liveDeps, planDay, syncPublished, testDeps, todayPlan, writeArticle, type Deps } from './writer';

export type Env = { http?: Http; spy?: SpyHttp; writer?: Deps; send: (text: string) => Promise<boolean> };

/** Mỗi việc chỉ đánh dấu xong sau khi chạy xong, nên khởi động lại thì làm bù mà không làm trùng. */
async function once(key: string, fn: () => Promise<unknown>) {
  if (await getSetting(key, false)) return;
  if (Date.now() < (await getSetting<number>(`retry:${key}`, 0))) return;
  try { await fn(); await setSetting(key, true); }
  catch (e) { await setSetting(`retry:${key}`, Date.now() + 30 * 60_000); console.error(new Date().toISOString(), key, (e as Error).message); }
}

/** Bài đang viết dở khi máy tắt thì đưa về hàng chờ. */
export const recover = () => db.update(contentPlan).set({ status: 'planned' }).where(eq(contentPlan.status, 'drafting'));

export async function growthTick(env: Env, now = new Date()) {
  const day = vnDay(now);
  await syncPublished(now);
  await pingIndex().catch((e) => console.error('Không báo được công cụ tìm kiếm:', (e as Error).message));
  await reports(env, now);
  if (await getSetting('growth_paused', false)) return;
  const mode = await providerMode();
  if (now >= vnAt(day, GROWTH.researchAt)) {
    await once(`done:${day}:trends`, () => trends(env.http ?? liveHttp, now));
    await once(`done:${day}:discover`, () => discover(env.http ?? liveHttp));
    await once(`done:${day}:spy`, () => spy(env.spy ?? liveSpy, now));
    await once(`done:${day}:optimize`, () => optimize(now));
  }
  if (mode === 'none' || now < vnAt(day, GROWTH.writeFrom)) return;
  if (now.getTime() < (await getSetting<number>('write_backoff', 0))) return;
  await planDay(now, day);
  const next = (await todayPlan(day)).find((p) => p.status === 'planned');
  if (!next) return;
  const deps = env.writer ?? (mode === 'test' ? testDeps : liveDeps);
  try {
    await writeArticle(next.id, deps);
    await learn(deps.ask).catch((e) => console.error('Không rút được bài học:', (e as Error).message));
  } catch (e) {
    const message = (e as Error).message.slice(0, 300);
    const fails = next.notes.filter((n) => n.startsWith('Lỗi:')).length + 1;
    await db.update(contentPlan).set({ status: fails >= 3 ? 'held' : 'planned', notes: [...next.notes, `Lỗi: ${message}`] }).where(and(eq(contentPlan.id, next.id)));
    await setSetting('write_backoff', now.getTime() + 30 * 60_000);
    await env.send(`⚠️ Chưa viết được bài “${next.keyword}”: ${message}\nThử lại sau 30 phút.`);
  }
}

export const reportTimes = () => getSetting<string[]>('report_times', [...GROWTH.reportTimes]);
/** Gửi báo cáo theo giờ; lỡ nhiều mốc thì chỉ gửi mốc mới nhất. */
export async function reports(env: Env, now = new Date()) {
  const day = vnDay(now);
  const due = (await reportTimes()).filter((t) => now >= vnAt(day, t)).sort();
  if (!due.length) return;
  const key = `report:${day}:${due.at(-1)}`;
  if (await getSetting(key, false)) return;
  if (await env.send(await buildReport(now))) await setSetting(key, true);
}
