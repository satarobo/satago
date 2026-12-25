import { and, desc, eq, gte, or, sql } from 'drizzle-orm';
import { GROWTH } from '@/config/growth';
import { db } from '@/db/client';
import { competitorPages, competitors } from '@/db/schema';
import { requirePermission, type Actor } from '../rbac';
import { listPublished } from '../entries';
import { getSetting, setSetting } from '../settings';
import { fetchText, outline, parseFeed, siteMaps } from '../web/fetch';
import { jaccard } from './writer';

export type SpyHttp = { sitemaps: (domain: string) => Promise<string[]>; get: (url: string) => Promise<string> };
export const liveSpy: SpyHttp = { sitemaps: siteMaps, get: fetchText };
export type Suggestion = { kind: 'viết bài' | 'sửa bài' | 'kéo traffic'; text: string; url?: string };

export async function addCompetitor(actor: Actor, domain: string, addedBy = 'người dùng') {
  requirePermission(actor, 'entry.publish');
  const host = domain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) return null;
  await db.insert(competitors).values({ domain: host, addedBy }).onConflictDoNothing();
  return host;
}

async function sitemapUrls(domain: string, http: SpyHttp) {
  const queue = (await http.sitemaps(domain).catch(() => [])).slice(0, 3);
  if (!queue.length) queue.push(`https://${domain}/sitemap.xml`);
  const out = new Map<string, string | null>(), seen = new Set<string>();
  for (let n = 0; queue.length && n < 8; n++) {
    try {
      const next = queue.shift()!;
      if (seen.has(next)) continue;
      seen.add(next);
      const feed = parseFeed(await http.get(next));
      for (const i of feed.items) if (i.url.startsWith('https://')) out.set(i.url, i.date);
      queue.push(...feed.children.filter((c) => /post|bai|blog|news|tin/i.test(c)), ...feed.children);
    } catch { /* sơ đồ trang lỗi hoặc cấm đọc */ }
  }
  // Giữ các trang mới sửa gần nhất, kẻo sơ đồ lớn xếp cũ trước sẽ che mất bài mới.
  const time = (v: string | null) => (v ? Date.parse(v) || 0 : 0);
  return new Map([...out].sort((a, b) => time(b[1]) - time(a[1])).slice(0, GROWTH.competitorPages));
}

/** Theo dõi sơ đồ trang công khai của đối thủ. Lần đầu chỉ lấy mốc; lần sau mới biết bài mới hay sửa. */
export async function spy(http: SpyHttp = liveSpy, now = new Date()) {
  for (const c of await db.select().from(competitors).where(eq(competitors.active, true))) {
    const urls = await sitemapUrls(c.domain, http);
    if (!urls.size) continue;
    const known = new Map((await db.select().from(competitorPages).where(eq(competitorPages.competitorId, c.id))).map((p) => [p.url, p]));
    for (const [url, lastmod] of urls) {
      const old = known.get(url);
      if (!old) await db.insert(competitorPages).values({ url, competitorId: c.id, lastmod, baseline: !c.checkedAt }).onConflictDoNothing();
      else if (lastmod && old.lastmod && lastmod !== old.lastmod) await db.update(competitorPages).set({ lastmod, changedAt: now }).where(eq(competitorPages.url, url));
    }
    await db.update(competitors).set({ checkedAt: now }).where(eq(competitors.id, c.id));
  }
  return suggest(http, now);
}

async function suggest(http: SpyHttp, now: Date) {
  const since = new Date(now.getTime() - 7 * 86400_000);
  const rows = await db.select().from(competitorPages).where(or(and(eq(competitorPages.baseline, false), gte(competitorPages.firstSeen, since)), gte(competitorPages.changedAt, since))).orderBy(desc(competitorPages.firstSeen)).limit(40);
  const titles = (await listPublished(['article'])).map((a) => a.data.title as string);
  const out: Suggestion[] = [];
  for (const r of rows) {
    if (out.length >= 6 || !/hoc|trai|tour|du-lich|ngoai|trai-nghiem|stem/i.test(r.url)) continue;
    let title = '';
    try { title = outline(await http.get(r.url)).title; } catch { continue; }
    if (!title) continue;
    const ours = titles.find((t) => jaccard(t, title) >= 0.35);
    out.push(ours ? { kind: 'sửa bài', text: `Đối thủ vừa ${r.changedAt ? 'sửa' : 'đăng'} “${title}”. Bổ sung ý còn thiếu cho bài “${ours}”.`, url: r.url }
      : { kind: 'viết bài', text: `Đối thủ vừa ${r.changedAt ? 'sửa' : 'đăng'} “${title}”, mình chưa có bài tương tự.`, url: r.url });
  }
  if (titles.length) out.push({ kind: 'kéo traffic', text: `Chia sẻ bài mới nhất “${titles[0]}” lên fanpage và nhóm phụ huynh, kèm quà tặng cẩm nang.` });
  await setSetting('spy_latest', { at: now.toISOString(), suggestions: out });
  return out;
}
export const latestSpy = () => getSetting<{ at: string; suggestions: Suggestion[] }>('spy_latest', { at: '', suggestions: [] });
export const competitorList = () => db.select({ id: competitors.id, domain: competitors.domain, active: competitors.active, addedBy: competitors.addedBy, checkedAt: competitors.checkedAt, pages: sql<number>`(select count(*)::int from competitor_pages p where p.competitor_id = competitors.id)` }).from(competitors).orderBy(competitors.domain);
