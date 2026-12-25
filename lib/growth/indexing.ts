import { randomBytes } from 'node:crypto';
import { listPublished } from '../entries';
import { getSetting, setSetting, siteUrl } from '../settings';

export async function indexNowKey() {
  let key = await getSetting<string>('indexnow_key', '');
  if (!key) await setSetting('indexnow_key', (key = randomBytes(16).toString('hex')));
  return key;
}
export const isPublicSite = (url = siteUrl()) => url.startsWith('https://') && !/localhost|127\.0\.0\.1|\.local\b/.test(url);

/**
 * Báo cho công cụ tìm kiếm bài mới/sửa qua IndexNow (Bing, Yandex, Seznam, Naver). Google không nhận cách này:
 * Google đọc sơ đồ trang (nộp một lần trong Search Console). Chạy trên localhost thì chỉ xếp hàng chờ tên miền.
 */
export async function pingIndex(post: typeof fetch = fetch) {
  const done = await getSetting<Record<string, string>>('indexed', {});
  const waiting = (await listPublished(['article', 'topic'])).filter((a) => a.origin === 'real')
    .map((a) => ({ url: `${siteUrl()}/kien-thuc/${a.slug}`, stamp: new Date(a.updatedAt).toISOString() })).filter((a) => done[a.url] !== a.stamp);
  if (!waiting.length || !isPublicSite()) return { sent: 0, waiting: waiting.length, connected: isPublicSite() };
  const res = await post('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({ host: new URL(siteUrl()).host, key: await indexNowKey(), keyLocation: `${siteUrl()}/indexnow.txt`, urlList: waiting.map((a) => a.url) }),
  });
  if (res.status !== 200 && res.status !== 202) return { sent: 0, waiting: waiting.length, connected: true };
  for (const a of waiting) done[a.url] = a.stamp;
  await setSetting('indexed', done);
  return { sent: waiting.length, waiting: 0, connected: true };
}
