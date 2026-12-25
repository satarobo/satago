import { SITE } from '@/config/business';
import { listPublished } from '@/lib/entries';
import { siteUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';
const x = (v: string) => v.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
export async function GET() {
  const items = (await listPublished(['article'])).filter((a) => a.origin === 'real').slice(0, 30);
  const body = items.map((a) => `<item><title>${x(a.data.title)}</title><link>${siteUrl()}/kien-thuc/${a.slug}</link><guid>${siteUrl()}/kien-thuc/${a.slug}</guid><description>${x(a.data.summary ?? '')}</description>${a.publishedAt ? `<pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>` : ''}</item>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${x(SITE.name)} – Kiến thức</title><link>${siteUrl()}/kien-thuc</link><description>${x(SITE.descriptor)}</description>${body}</channel></rss>`, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } });
}
