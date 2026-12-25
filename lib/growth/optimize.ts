import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { findings, searchMetrics } from '@/db/schema';
import { applyExperiment, propose } from '../feedback/loop';
import { TESTABLE } from '../feedback/detectors';
import { upsertKeywords } from '../keywords';
import { addDays, day } from '../metrics';
import { getSetting } from '../settings';
import { classify, priorityOf, relevant } from './keywords';
import { WRITER } from './writer';

export type Rank = { query: string; position: number; previous: number | null; clicks: number; impressions: number };
/** Thứ hạng 7 ngày gần nhất so với 7 ngày trước, chỉ từ số liệu Search Console đã nhập. */
export async function rankReport(now = new Date()): Promise<Rank[]> {
  const read = (from: number, to: number) => db.select({
    query: searchMetrics.query, position: sql<number>`sum(position * impressions) / nullif(sum(impressions),0)`, clicks: sql<number>`sum(clicks)::int`, impressions: sql<number>`sum(impressions)::int`,
  }).from(searchMetrics).where(and(eq(searchMetrics.origin, 'real'), gte(searchMetrics.day, day(addDays(now, -from))), sql`${searchMetrics.day} < ${day(addDays(now, -to))}`)).groupBy(searchMetrics.query);
  const [cur, prev] = await Promise.all([read(7, -1), read(14, 7)]);
  const before = new Map(prev.map((p) => [p.query, Number(p.position)]));
  return cur.filter((c) => c.query && c.position != null).map((c) => ({ ...c, position: Number(c.position), previous: before.get(c.query) ?? null })).sort((a, b) => b.impressions - a.impressions).slice(0, 30);
}

/** Truy vấn thật người ta đã tìm thành từ khóa mới; ở chế độ tự động thì áp dụng luôn đề xuất tối ưu (vòng phản hồi sẽ đo và tự khôi phục nếu kém). */
export async function optimize(now = new Date()) {
  const ranks = await rankReport(now);
  const added = await upsertKeywords(ranks.filter((r) => relevant(r.query)).map((r) => ({ term: r.query, intent: 'thông tin', group: classify(r.query), channel: '', targetUrl: '', priority: priorityOf(r.query), source: 'Search Console' })));
  let applied = 0;
  if (await getSetting('autopilot', false)) {
    for (const f of await db.select().from(findings).where(and(eq(findings.status, 'open'), eq(findings.origin, 'real')))) {
      if (!TESTABLE.includes(f.detector)) continue;
      try { const exp = await propose(null, f.id, now); await applyExperiment(WRITER, exp.id, now); applied++; } catch { /* trang đang thử nghiệm hoặc không sửa được: bỏ qua */ }
    }
  }
  return { keywords: added.added, applied };
}
