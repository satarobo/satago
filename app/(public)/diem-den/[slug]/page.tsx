import { coverSrc } from '@/config/images';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Markdown } from '@/components/markdown';
import { ViewEvent } from '@/components/tracker';
import { Breadcrumb, EntryCard, Hero, labels, SampleBadge, Section } from '@/components/ui';
import { GRADE_BANDS, REGIONS, THEMES } from '@/config/business';
import { findRedirect, getPublished, listPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata(await getPublished('destination', slug), `/diem-den/${slug}`);
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const item = await getPublished('destination', slug);
  if (!item || (!item.data.verified && item.origin !== 'sample')) {
    const r = await findRedirect(`/diem-den/${slug}`);
    if (r) permanentRedirect(r.toPath);
    notFound();
  }
  const d = item.data;
  const programs = (await listPublished(['program'])).filter((p) => p.data.destinations?.includes(slug) || p.data.themes?.some((t: string) => d.themes?.includes(t))).slice(0, 3);
  return (
    <>
      <Hero title={d.title} lead={d.summary} image={coverSrc(slug, d)}><SampleBadge origin={item.origin} /></Hero>
      <div className="wrap pb-10">
        <Breadcrumb items={[['Điểm đến', '/diem-den'], [d.title]]} />
        <p className="flex flex-wrap gap-1">{[...labels(REGIONS, d.region), ...labels(THEMES, d.themes), ...labels(GRADE_BANDS, d.gradeBands)].map((c) => <span key={c} className="badge">{c}</span>)}</p>
        <Markdown source={d.body} />
        {d.highlights?.length > 0 && <><h2 className="h3 mt-6">Điểm nổi bật</h2><ul className="list-disc pl-6">{d.highlights.map((h: string) => <li key={h}>{h}</li>)}</ul></>}
        {d.safety && <><h2 className="h3 mt-6">Lưu ý an toàn</h2><Markdown source={d.safety} /></>}
        <h2 className="h3 mt-6">Tiếp cận</h2><Markdown source={d.access || 'Chưa công bố.'} />
        <p className="mt-4 text-sm text-muted">{d.verified ? `Đã xác minh: ${d.verifiedSource}` : 'Chưa xác minh.'} · Rà soát gần nhất: {d.reviewedAt || 'chưa có'}</p>
        <Link href={`/tu-van?destination=${slug}`} className="btn-primary mt-4" data-cta="destination_contact">Hỏi về điểm đến này</Link>
      </div>
      {programs.length > 0 && <Section title="Chương trình liên quan" soft><div className="grid-cards">{programs.map((p) => <EntryCard key={p.id} item={p} />)}</div></Section>}
      <ViewEvent name="view_destination" slug={slug} />
    </>
  );
}
