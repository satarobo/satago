import type { MetadataRoute } from 'next';
import { kindSpec } from '@/config/fields';
import { listPublished } from '@/lib/entries';
import { siteUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const items = (await listPublished(['category', 'program', 'destination', 'topic', 'article', 'page', 'job', 'policy'])).filter((i) => i.origin === 'real' && (i.kind !== 'destination' || i.data.verified));
  const fixed = ['/', '/chuong-trinh', '/nha-truong', '/phu-huynh', '/diem-den', '/kien-thuc', '/tu-van', '/lien-he', '/hop-tac', '/hoi-dap', '/tuyen-dung'];
  return [...fixed.map((p) => ({ url: siteUrl() + p })), ...items.map((i) => ({ url: siteUrl() + kindSpec(i.kind).path(i.slug), lastModified: i.updatedAt }))];
}
