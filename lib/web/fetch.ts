import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { XMLParser } from 'fast-xml-parser';
import { parse } from 'node-html-parser';
import robotsParser from 'robots-parser';
import { normalize } from '../text';

/** Đọc trang công khai: chỉ https, chặn địa chỉ nội bộ (kể cả sau chuyển hướng), tôn trọng robots.txt, giới hạn dung lượng. */
export const UA = 'SataGoBot/1.0';
const MAX_BYTES = 2_000_000, TIMEOUT = 20_000, GAP = 1500;

export function privateAddress(ip: string): boolean {
  if (ip.includes(':')) { const v = ip.toLowerCase(); return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || (v.startsWith('::ffff:') && privateAddress(v.slice(7))); }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}
export async function assertPublicUrl(raw: string) {
  const u = new URL(raw);
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) throw new Error('Địa chỉ không được phép.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!addresses.length || addresses.some(privateAddress)) throw new Error('Địa chỉ nội bộ bị chặn.');
  return u;
}

const last = new Map<string, number>(), robots = new Map<string, ReturnType<typeof robotsParser>>();
async function get(url: string, hops = 0): Promise<{ status: number; body: string; url: string }> {
  const u = await assertPublicUrl(url);
  const wait = GAP - (Date.now() - (last.get(u.host) ?? 0));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last.set(u.host, Date.now());
  const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT), headers: { 'user-agent': UA, 'accept-language': 'vi-VN,vi;q=0.9' } });
  const next = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && next) { if (hops >= 3) throw new Error('Chuyển hướng quá nhiều.'); return get(new URL(next, u).href, hops + 1); }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Trang quá lớn.');
    chunks.push(chunk);
  }
  return { status: res.status, body: Buffer.concat(chunks).toString('utf8'), url: u.href };
}
async function rules(origin: string) {
  let r = robots.get(origin);
  if (!r) {
    const res = await get(`${origin}/robots.txt`).catch(() => null);
    // Không đọc được robots.txt (lỗi máy chủ) thì coi như cấm, không đoán.
    const text = res && res.status === 200 ? res.body : res && res.status >= 400 && res.status < 500 ? '' : 'User-agent: *\nDisallow: /';
    robots.set(origin, (r = robotsParser(`${origin}/robots.txt`, text)));
  }
  return r;
}
export async function fetchText(url: string): Promise<string> {
  const u = await assertPublicUrl(url);
  if ((await rules(u.origin)).isAllowed(u.href, UA) === false) throw new Error('robots.txt không cho phép.');
  const res = await get(u.href);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  return res.body;
}
export const siteMaps = async (domain: string) => (await rules(`https://${domain}`)).getSitemaps();

export type Outline = { title: string; h2: string[]; h3: string[]; words: number; hasTable: boolean; hasFaq: boolean; text: string };
export function outline(html: string): Outline {
  const root = parse(html);
  root.querySelectorAll('script,style,noscript,nav,header,footer,aside,form,svg').forEach((n) => n.remove());
  const main = root.querySelector('article') ?? root.querySelector('main') ?? root.querySelector('body') ?? root;
  const texts = (s: string) => main.querySelectorAll(s).map((n) => n.text.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 30);
  const text = main.structuredText.replace(/\s+/g, ' ').trim();
  const h2 = texts('h2'), h3 = texts('h3');
  return { title: (root.querySelector('title')?.text ?? '').trim().slice(0, 200), h2, h3, words: text ? text.split(' ').length : 0, hasTable: !!main.querySelector('table'), hasFaq: /câu hỏi thường gặp|hỏi đáp|faq/i.test([...h2, ...h3].join(' ')), text };
}

export function shingles(text: string, k: number) {
  const w = normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(' '));
  return out;
}
export const overlap = (draft: string, sources: Set<string>, k: number) => {
  const mine = shingles(draft, k);
  return mine.size ? [...mine].filter((s) => sources.has(s)).length / mine.size : 0;
};

export type FeedItem = { title: string; url: string; date: string | null };
const xml = new XMLParser({ ignoreAttributes: true, processEntities: true });
const many = (v: any): any[] => (Array.isArray(v) ? v : v ? [v] : []);
/** RSS, sitemap hoặc sitemap chỉ mục. */
export function parseFeed(body: string): { items: FeedItem[]; children: string[] } {
  const d = xml.parse(body);
  const items: FeedItem[] = [
    ...many(d.rss?.channel?.item).map((i) => ({ title: String(i.title ?? ''), url: String(i.link ?? ''), date: i.pubDate ? String(i.pubDate) : null })),
    ...many(d.urlset?.url).map((u) => ({ title: '', url: String(u.loc ?? ''), date: u.lastmod ? String(u.lastmod) : null })),
  ];
  return { items, children: many(d.sitemapindex?.sitemap).map((s) => String(s.loc ?? '')) };
}
