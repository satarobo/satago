import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { events, leads, searchMetrics } from '@/db/schema';
import { audit } from './audit';
import { invalid } from './errors';
import { requirePermission, type Actor } from './rbac';
import { parseCsv } from './text';

export const day = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);

const row = z.object({ day: z.iso.date(), path: z.string().regex(/^\/[^?#]*$/), query: z.string().max(200), impressions: z.number().int().min(0), clicks: z.number().int().min(0), position: z.number().min(0).max(1000) });
export type MetricRow = z.infer<typeof row>;

export async function saveMetrics(rows: MetricRow[], origin: 'real' | 'test', source: string) {
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(searchMetrics).values(rows.slice(i, i + 500).map((r) => ({ ...r, origin, source })))
      .onConflictDoUpdate({ target: [searchMetrics.day, searchMetrics.path, searchMetrics.query, searchMetrics.origin], set: { impressions: sql`excluded.impressions`, clicks: sql`excluded.clicks`, position: sql`excluded.position`, source } });
  }
}

const pick = (r: Record<string, string>, ...names: string[]) => names.map((n) => r[n]).find((v) => v !== undefined && v !== '');
/** Nhập tệp xuất từ Google Search Console: Date, Page, Query, Clicks, Impressions, Position. Đây là dữ liệu thật. */
export async function importSearchCsv(actor: Actor, csv: string, dryRun: boolean) {
  requirePermission(actor, 'seo.edit');
  const good: MetricRow[] = [], errors: string[] = [];
  parseCsv(csv).forEach((r, i) => {
    let path = pick(r, 'Page', 'page', 'Trang', 'path') ?? '';
    try { if (path.startsWith('http')) path = new URL(path).pathname; } catch { /* báo lỗi ở dưới */ }
    const parsed = row.safeParse({
      day: pick(r, 'Date', 'date', 'Ngày'), path, query: pick(r, 'Query', 'query', 'Truy vấn') ?? '',
      impressions: Number(pick(r, 'Impressions', 'impressions', 'Lượt hiển thị')), clicks: Number(pick(r, 'Clicks', 'clicks', 'Số lần nhấp')),
      position: Number(String(pick(r, 'Position', 'position', 'Vị trí') ?? '').replace(',', '.')),
    });
    if (parsed.success) good.push(parsed.data);
    else errors.push(`Dòng ${i + 2}: ${parsed.error.issues.map((x) => `${String(x.path[0])} không hợp lệ`).join(', ')}`);
  });
  if (!good.length) throw invalid(`Không có dòng hợp lệ. ${errors.slice(0, 3).join('; ')}`);
  if (!dryRun) { await saveMetrics(good, 'real', 'gsc_csv'); await audit(actor, 'metrics.import', 'gsc_csv', { rows: good.length }); }
  return { valid: good.length, invalid: errors.length, errors: errors.slice(0, 20), saved: !dryRun };
}

export type PageStats = { impressions: number; clicks: number; position: number | null; views: number; ctaClicks: number; leads: number };
const empty = (): PageStats => ({ impressions: 0, clicks: 0, position: null, views: 0, ctaClicks: 0, leads: 0 });

/** Tổng hợp theo trang trong khoảng [from, to). Mỗi lần chỉ một nguồn gốc dữ liệu. */
export async function pageStats(from: Date, to: Date, origin: string) {
  const out = new Map<string, PageStats>();
  const get = (p: string) => out.get(p) ?? out.set(p, empty()).get(p)!;
  const search = await db.select({
    path: searchMetrics.path, impressions: sql<number>`sum(${searchMetrics.impressions})::int`, clicks: sql<number>`sum(${searchMetrics.clicks})::int`,
    position: sql<number>`sum(${searchMetrics.position} * ${searchMetrics.impressions}) / nullif(sum(${searchMetrics.impressions}), 0)`,
  }).from(searchMetrics).where(and(eq(searchMetrics.origin, origin), gte(searchMetrics.day, day(from)), lt(searchMetrics.day, day(to)))).groupBy(searchMetrics.path);
  for (const s of search) Object.assign(get(s.path), { impressions: s.impressions, clicks: s.clicks, position: s.position === null ? null : Number(s.position) });
  const ev = await db.select({ path: events.path, name: events.name, n: sql<number>`count(*)::int` }).from(events)
    .where(and(eq(events.origin, origin), gte(events.createdAt, from), lt(events.createdAt, to))).groupBy(events.path, events.name);
  for (const e of ev) {
    if (e.name === 'page_view') get(e.path).views += e.n;
    if (e.name === 'cta_click') get(e.path).ctaClicks += e.n;
    if (e.name === 'lead_submit_success') get(e.path).leads += e.n;
  }
  return out;
}

/** KPI cho bảng điều khiển: nguồn chưa kết nối trả về null, không phải 0. */
export async function kpis(from: Date, to: Date, origin: string) {
  const [{ n: searchRows, impressions, clicks, position, last }] = await db.select({
    n: sql<number>`count(*)::int`, impressions: sql<number>`coalesce(sum(impressions),0)::int`, clicks: sql<number>`coalesce(sum(clicks),0)::int`,
    position: sql<number | null>`sum(position * impressions) / nullif(sum(impressions), 0)`, last: sql<string | null>`max(day)::text`,
  }).from(searchMetrics).where(and(eq(searchMetrics.origin, origin), gte(searchMetrics.day, day(from)), lt(searchMetrics.day, day(to))));
  const range = and(eq(events.origin, origin), gte(events.createdAt, from), lt(events.createdAt, to));
  const byName = await db.select({ name: events.name, n: sql<number>`count(*)::int` }).from(events).where(range).groupBy(events.name);
  const count = (n: string) => byName.find((b) => b.name === n)?.n ?? 0;
  const [{ sessions }] = await db.select({ sessions: sql<number>`count(distinct nullif(session_id, ''))::int` }).from(events).where(range);
  const channels = await db.select({ channel: events.channel, name: events.name, n: sql<number>`count(*)::int` }).from(events).where(range).groupBy(events.channel, events.name);
  const leadRange = and(eq(leads.origin, origin), gte(leads.createdAt, from), lt(leads.createdAt, to));
  const [{ total, qualified }] = await db.select({ total: sql<number>`count(*)::int`, qualified: sql<number>`count(*) filter (where status not in ('NEW','CONTACTED','CLOSED_LOST','INVALID'))::int` }).from(leads).where(leadRange);
  return {
    search: searchRows ? { impressions, clicks, ctr: impressions ? clicks / impressions : null, position: position === null ? null : Number(position), lastDay: last } : null,
    views: count('page_view'), sessions, ctaClicks: count('cta_click'), formStarts: count('form_start'), formErrors: count('lead_submit_error'), scroll75: count('article_scroll_75'),
    leads: total, qualified, conversion: sessions ? total / sessions : null,
    channels: [...new Set(channels.map((c) => c.channel))].map((ch) => ({
      channel: ch, views: channels.filter((c) => c.channel === ch && c.name === 'page_view').reduce((a, b) => a + b.n, 0),
      leads: channels.filter((c) => c.channel === ch && c.name === 'lead_submit_success').reduce((a, b) => a + b.n, 0),
    })),
  };
}
