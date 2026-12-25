import { desc, eq, sql } from 'drizzle-orm';
import { OPPORTUNITY_WEIGHTS } from '@/config/business';
import { db } from '@/db/client';
import { keywords } from '@/db/schema';
import { audit } from './audit';
import { invalid, notFound } from './errors';
import { requirePermission, type Actor } from './rbac';
import { normalize, parseCsv } from './text';

export type Factors = Partial<Record<keyof typeof OPPORTUNITY_WEIGHTS, number>>;

/** Thiếu bất kỳ yếu tố nào thì không chấm điểm tổng — không bịa số. */
export function opportunity(factors: Factors) {
  let got = 0, sum = 0, weight = 0;
  for (const [k, w] of Object.entries(OPPORTUNITY_WEIGHTS)) {
    const v = factors[k as keyof Factors];
    if (typeof v === 'number' && v >= 0 && v <= 1) { got++; sum += v * w; weight += w; }
  }
  const total = Object.keys(OPPORTUNITY_WEIGHTS).length;
  return { score: got === total ? Math.round(sum) : null, partial: weight ? Math.round((sum / weight) * 100) : null, coverage: got / total, status: got === total ? 'SCORED' : 'NEEDS_DATA' };
}

export type KeywordRow = { term: string; intent: string; group: string; channel: string; targetUrl: string; priority: string; source: string };
export function readKeywordCsv(csv: string, source: string): KeywordRow[] {
  return parseCsv(csv).map((r) => ({
    term: r['keyword'] ?? r['Từ khóa'] ?? r['term'] ?? '', intent: r['intent'] ?? r['Intent đề xuất'] ?? '', group: r['group'] ?? r['Nhóm'] ?? '',
    channel: r['channel_id'] ?? '', targetUrl: r['target_url'] ?? r['URL Hub đề xuất'] ?? '', priority: r['priority'] ?? r['Ưu tiên seed'] ?? 'P3', source,
  })).filter((r) => r.term.trim());
}

/** Gộp trùng theo (từ khoá chuẩn hoá, ngôn ngữ, intent); giữ mọi nguồn. */
export async function upsertKeywords(rows: KeywordRow[], dryRun = false, origin = 'real') {
  const existing = new Map((await db.select().from(keywords)).map((k) => [`${k.normalized}|${k.intent}`, k]));
  const fresh = new Map<string, KeywordRow & { normalized: string; sources: string[] }>();
  const merged = new Map<string, Set<string>>();
  let duplicates = 0;
  for (const r of rows) {
    const n = normalize(r.term), intent = r.intent.trim().toLowerCase(), key = `${n}|${intent}`;
    if (existing.has(key)) { duplicates++; merged.set(key, (merged.get(key) ?? new Set(existing.get(key)!.sources)).add(r.source)); }
    else if (fresh.has(key)) { duplicates++; const f = fresh.get(key)!; if (!f.sources.includes(r.source)) f.sources.push(r.source); }
    else fresh.set(key, { ...r, intent, normalized: n, sources: [r.source] });
  }
  if (!dryRun) {
    const values = [...fresh.values()].map(({ source, ...v }) => ({ ...v, term: v.term.trim(), cluster: v.targetUrl || null, origin }));
    for (let i = 0; i < values.length; i += 200) await db.insert(keywords).values(values.slice(i, i + 200)).onConflictDoNothing();
    for (const [key, sources] of merged) await db.update(keywords).set({ sources: [...sources] }).where(eq(keywords.id, existing.get(key)!.id));
  }
  return { total: rows.length, added: fresh.size, duplicates, saved: !dryRun };
}

export async function importKeywords(actor: Actor, csv: string, source: string, dryRun: boolean) {
  requirePermission(actor, 'seo.edit');
  const rows = readKeywordCsv(csv, source);
  if (!rows.length) throw invalid('Tệp không có cột “keyword” hoặc “Từ khóa”.');
  const result = await upsertKeywords(rows, dryRun);
  if (!dryRun) await audit(actor, 'keywords.import', source, result);
  return result;
}

export async function scoreKeyword(actor: Actor, id: string, factors: Factors, extra: { cluster?: string; targetUrl?: string; plannedFor?: string | null }) {
  requirePermission(actor, 'seo.edit');
  const [k] = await db.select().from(keywords).where(eq(keywords.id, id));
  if (!k) throw notFound();
  const next = { ...k.factors, ...factors };
  await db.update(keywords).set({ factors: next, status: opportunity(next).status, ...extra }).where(eq(keywords.id, id));
  await audit(actor, 'keyword.update', id);
}

export async function listKeywords(filter: { q?: string; channel?: string; page?: number }) {
  const size = 50, page = Math.max(1, filter.page ?? 1);
  const where = sql`true ${filter.q ? sql`and ${keywords.normalized} like ${'%' + normalize(filter.q) + '%'}` : sql``} ${filter.channel ? sql`and ${keywords.channel} = ${filter.channel}` : sql``}`;
  const rows = await db.select().from(keywords).where(where).orderBy(keywords.priority, desc(keywords.createdAt), keywords.term).limit(size).offset((page - 1) * size);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(keywords).where(where);
  return { rows, total: n, pages: Math.max(1, Math.ceil(n / size)), page };
}
export async function clusters() {
  return db.select({ cluster: keywords.cluster, n: sql<number>`count(*)::int`, channels: sql<string>`string_agg(distinct nullif(channel, ''), ', ')` })
    .from(keywords).where(sql`${keywords.cluster} is not null`).groupBy(keywords.cluster).orderBy(sql`count(*) desc`).limit(40);
}
