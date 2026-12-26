import Link from 'next/link';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import { coverSrc } from '@/config/images';
import type { Published } from '@/lib/entries';
import { formatDate } from '@/lib/text';
import { Photo, SampleBadge } from './ui';

export const categoryLabel = (k: string) => (KNOWLEDGE_CATEGORIES as Record<string, string>)[k] ?? k;
export const readingMinutes = (d: Record<string, any>) => Math.max(1, Math.round(`${d.quickAnswer ?? ''} ${d.body ?? ''}`.split(/\s+/).filter(Boolean).length / 200));

/** Ảnh bìa: ảnh riêng của bài, chưa có thì ảnh minh họa theo chuyên mục. */
export function Cover({ slug, data, hero }: { slug: string; data: Record<string, any>; hero?: boolean }) {
  const src = coverSrc(slug, data);
  return src ? <Photo src={src} alt={hero ? `Ảnh minh họa: ${data.title}` : ''} eager={hero} className={hero ? 'aspect-[16/9] rounded-[20px]' : 'aspect-[16/9]'} /> : null;
}

export function ArticleCard({ item }: { item: Published }) {
  const d = item.data;
  return (
    <article className="lift relative flex flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-sm">
      <Cover slug={item.slug} data={d} />
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="flex flex-wrap gap-2"><span className="badge">{categoryLabel(d.category)}</span><SampleBadge origin={item.origin} /></p>
        <h3 className="h3"><Link href={`/kien-thuc/${item.slug}`} className="after:absolute after:inset-0">{d.title}</Link></h3>
        <p className="line-clamp-3 text-sm text-muted">{d.summary}</p>
        <p className="mt-auto pt-2 text-xs text-muted">{formatDate(item.publishedAt)} · {readingMinutes(d)} phút đọc</p>
      </div>
    </article>
  );
}
