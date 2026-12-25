import Link from 'next/link';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import type { Published } from '@/lib/entries';
import { formatDate } from '@/lib/text';
import { SampleBadge } from './ui';

export const categoryLabel = (k: string) => (KNOWLEDGE_CATEGORIES as Record<string, string>)[k] ?? k;
export const readingMinutes = (d: Record<string, any>) => Math.max(1, Math.round(`${d.quickAnswer ?? ''} ${d.body ?? ''}`.split(/\s+/).filter(Boolean).length / 200));

/** Ảnh bìa: ảnh trong thư viện nếu có, không thì bìa theo chuyên mục (không dùng ảnh giả người thật). */
export function Cover({ data, hero }: { data: Record<string, any>; hero?: boolean }) {
  const shape = hero ? 'aspect-[21/9] rounded-[20px]' : 'aspect-[16/9]';
  if (data.imageId) return <img src={`/api/media/${data.imageId}`} alt="" loading={hero ? 'eager' : 'lazy'} className={`${shape} w-full object-cover`} />;
  const hue = Object.keys(KNOWLEDGE_CATEGORIES).indexOf(data.category) % 3;
  const tone = ['from-primary to-primary-light', 'from-ink to-primary', 'from-primary-light to-accent'][Math.max(0, hue)];
  return (
    <div aria-hidden className={`${shape} flex w-full flex-col justify-between bg-gradient-to-br ${tone} p-5 text-white`}>
      <img src="/brand/symbol.svg" alt="" className="h-9 w-9 rounded-lg bg-white/90 p-1" />
      <p className={hero ? 'text-2xl font-bold' : 'text-base font-semibold'}>{categoryLabel(data.category)}</p>
    </div>
  );
}

export function ArticleCard({ item }: { item: Published }) {
  const d = item.data;
  return (
    <article className="relative flex flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-sm transition-shadow hover:shadow-md">
      <Cover data={d} />
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="flex flex-wrap gap-2"><span className="badge">{categoryLabel(d.category)}</span><SampleBadge origin={item.origin} /></p>
        <h3 className="h3"><Link href={`/kien-thuc/${item.slug}`} className="after:absolute after:inset-0">{d.title}</Link></h3>
        <p className="line-clamp-3 text-sm text-muted">{d.summary}</p>
        <p className="mt-auto pt-2 text-xs text-muted">{formatDate(item.publishedAt)} · {readingMinutes(d)} phút đọc</p>
      </div>
    </article>
  );
}
