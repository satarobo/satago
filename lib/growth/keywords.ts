import { eq } from 'drizzle-orm';
import { GROWTH } from '@/config/growth';
import { db } from '@/db/client';
import { keywords } from '@/db/schema';
import { upsertKeywords, type KeywordRow } from '../keywords';
import { getSetting, setSetting } from '../settings';
import { normalize } from '../text';
import { fetchText, parseFeed, UA } from '../web/fetch';

const has = (text: string, list: readonly string[]) => list.some((t) => ` ${text.toLowerCase()} `.includes(` ${t.toLowerCase()} `));
export const relevant = (term: string) => has(term.replace(/[.,:;!?"“”]/g, ' '), GROWTH.industry);
export function classify(term: string) {
  if (has(term, GROWTH.regions)) return 'Từ khóa địa lý';
  if (has(term, GROWTH.productTerms)) return 'Sản phẩm';
  if (has(term, GROWTH.industryTerms)) return 'Chuyên ngành';
  const words = term.trim().split(/\s+/).length;
  return words >= 5 ? 'Từ khóa dài' : words <= 3 ? 'Từ khóa ngắn' : 'Siêu rộng';
}
/** Ưu tiên theo dấu hiệu có nhu cầu mua; không phải số đo. */
export const priorityOf = (term: string) => (/báo giá|giá|tour|đăng ký|tổ chức|công ty/i.test(term) ? 'P1' : term.split(/\s+/).length >= 5 ? 'P2' : 'P3');
const row = (term: string, source: string, group = classify(term)): KeywordRow => ({ term, intent: /giá|tour|đăng ký|công ty/i.test(term) ? 'mua/tư vấn' : 'thông tin', group, channel: '', targetUrl: '', priority: priorityOf(term), source });

export type Http = { suggest: (q: string) => Promise<string[]>; feed: (url: string) => Promise<string> };
export const liveHttp: Http = {
  // Gợi ý tìm kiếm của Google (địa chỉ không chính thức, gọi thưa).
  suggest: async (q) => {
    const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&hl=vi&gl=vn&q=${encodeURIComponent(q)}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15_000) });
    await new Promise((r) => setTimeout(r, 800));
    return res.ok ? (((await res.json()) as [string, string[]])[1] ?? []) : [];
  },
  feed: fetchText,
};

/** Mở rộng từ khóa từ gợi ý tìm kiếm và ghép địa lý. */
export async function discover(http: Http = liveHttp) {
  const all = await db.select({ term: keywords.term }).from(keywords).where(eq(keywords.origin, 'real')).orderBy(keywords.priority, keywords.term);
  const cursor = await getSetting<number>('suggest_cursor', 0);
  const seeds = all.slice(cursor, cursor + GROWTH.suggestPerDay).map((k) => k.term);
  await setSetting('suggest_cursor', cursor + GROWTH.suggestPerDay >= all.length ? 0 : cursor + GROWTH.suggestPerDay);
  const region = GROWTH.regions[Math.floor(Date.now() / 86400_000) % GROWTH.regions.length];
  const found: KeywordRow[] = [];
  const errors: string[] = [];
  for (const seed of [...seeds, ...GROWTH.geoBases.map((b) => `${b} ${region}`)]) {
    try { for (const s of await http.suggest(seed)) if (relevant(s)) found.push(row(s, `gợi ý Google: ${seed}`)); }
    catch (e) { errors.push((e as Error).message); }
  }
  // Gợi ý tìm kiếm ít khi có địa danh, nên ghép sẵn chủ đề với địa bàn (chưa có số lượt tìm).
  const geo = GROWTH.geoBases.flatMap((b) => GROWTH.regions.map((r) => row(`${b} ${r}`, 'ghép địa lý', 'Từ khóa địa lý')));
  const result = await upsertKeywords([...geo, ...found.slice(0, GROWTH.newKeywordsPerDay)]);
  return { added: result.added, errors: errors.length };
}

const TOPIC = /trải nghiệm|ngoại khóa|ngoại khoá|trại hè|dã ngoại|tham quan|du lịch|học sinh|kỹ năng sống|bảo tàng|di sản|stem/i;

/** Tiêu đề xu hướng và báo giáo dục/du lịch trong 72 giờ, chỉ giữ mục liên quan ngành. */
export async function trends(http: Http = liveHttp, now = new Date()) {
  const hits: { title: string; url: string }[] = [];
  const topics = new Set<string>();
  let failed = 0;
  for (const url of GROWTH.trendFeeds) {
    try {
      for (const i of parseFeed(await http.feed(url)).items) {
        const t = i.date ? Date.parse(i.date) : NaN;
        if (now.getTime() - t <= GROWTH.trendHours * 3600_000 && TOPIC.test(i.title)) {
          hits.push({ title: i.title.trim(), url: i.url });
          topics.add(i.title.match(TOPIC)![0].toLowerCase());
        }
      }
    } catch { failed++; }
  }
  // Tiêu đề báo không phải từ khóa: lấy cụm người ta đang tìm quanh chủ đề đó. Không có số lượt tìm.
  const rows: KeywordRow[] = [];
  for (const topic of [...topics].slice(0, 6)) {
    try {
      for (const s of await http.suggest(`${topic} cho học sinh`)) if (relevant(s) && s.split(/\s+/).length >= 3) rows.push(row(s, `xu hướng ${topic}`, 'Xu hướng'));
    } catch { failed++; }
  }
  if (rows.length) await upsertKeywords(rows.slice(0, 20));
  await setSetting('trends_latest', { at: now.toISOString(), failed, items: hits.slice(0, 15) });
  return { items: hits, failed };
}
export const isKnown = async (term: string) => (await db.select({ id: keywords.id }).from(keywords).where(eq(keywords.normalized, normalize(term)))).length > 0;
