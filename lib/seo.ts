import type { Metadata } from 'next';
import type { Published } from './entries';

export function entryMetadata(item: Published | null, path: string, extra: { noindex?: boolean } = {}): Metadata {
  if (!item) return { title: 'Không tìm thấy', robots: { index: false } };
  const title = item.data.metaTitle || item.data.title;
  const description = item.data.metaDescription || item.data.summary;
  return {
    title: item.data.metaTitle ? { absolute: title } : title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, type: item.kind === 'article' ? 'article' : 'website', images: item.data.imageId ? [`/api/media/${item.data.imageId}`] : undefined },
    robots: item.origin === 'sample' || extra.noindex ? { index: false, follow: true } : undefined,
  };
}
