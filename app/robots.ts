import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: ['/', '/api/media/'], disallow: ['/admin', '/api/', '/qua-tang/'] }], sitemap: `${siteUrl()}/sitemap.xml` };
}
