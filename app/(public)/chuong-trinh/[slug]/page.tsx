import { coverSrc } from '@/config/images';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { flat, type SearchParams } from '@/components/filters';
import { Markdown } from '@/components/markdown';
import { ProgramList } from '@/components/program-list';
import { ViewEvent } from '@/components/tracker';
import { Breadcrumb, EntryCard, Hero, labels, SampleBadge, Section } from '@/components/ui';
import { DURATIONS, GRADE_BANDS, REGIONS, THEMES } from '@/config/business';
import { findRedirect, getPublished, listPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata(await getPublished('program', slug), `/chuong-trinh/${slug}`);
}

export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params;
  const item = await getPublished('program', slug);
  if (!item) {
    const r = await findRedirect(`/chuong-trinh/${slug}`);
    if (r) permanentRedirect(r.toPath);
    notFound();
  }
  const d = item.data;
  if (item.kind === 'category') return (
    <>
      <Hero title={d.title} lead={d.summary} image={coverSrc(slug, d)}><SampleBadge origin={item.origin} /></Hero>
      <div className="wrap"><Breadcrumb items={[['Chương trình', '/chuong-trinh'], [d.title]]} /><Markdown source={d.body} /></div>
      <ViewEvent name="view_hub" slug={slug} />
      <ProgramList base={`/chuong-trinh/${slug}`} params={await flat(searchParams)} category={slug} />
    </>
  );
  const related = (await listPublished(['program'])).filter((p) => p.id !== item.id && p.data.category === d.category).slice(0, 3);
  const info: [string, string][] = [['Đối tượng', labels(GRADE_BANDS, d.gradeBands).join(', ')], ['Chủ đề', labels(THEMES, d.themes).join(', ')], ['Khu vực', labels(REGIONS, d.regions).join(', ')], ['Thời lượng', labels(DURATIONS, d.duration).join('')]];
  const tabs: [string, string][] = [['tong-quan', 'Tổng quan'], ['lich-trinh', 'Lịch trình'], ['dieu-kien', 'Điều kiện'], ['cau-hoi', 'Câu hỏi']];
  const href = `/tu-van?program=${slug}`;
  return (
    <>
      <Hero title={d.title} lead={d.summary} image={coverSrc(slug, d)}><SampleBadge origin={item.origin} /></Hero>
      <div className="wrap">
        <Breadcrumb items={[['Chương trình', '/chuong-trinh'], [d.title]]} />
        <div className="grid gap-8 pb-12 lg:grid-cols-[1fr_320px]">
          <div>
            <nav aria-label="Mục trong trang" className="scroll-x sticky top-16 z-10 flex gap-2 border-b border-line bg-white py-2">{tabs.map(([id, l]) => <a key={id} href={`#${id}`} className="btn-sm min-h-11 whitespace-nowrap">{l}</a>)}</nav>
            <section id="tong-quan" className="scroll-mt-32 pt-4">
              <Markdown source={d.body} />
              {d.objectives?.length > 0 && <><h2 className="h3 mt-6">Mục tiêu học tập</h2><ul className="mt-2 list-disc pl-6">{d.objectives.map((o: string) => <li key={o}>{o}</li>)}</ul></>}
            </section>
            <section id="lich-trinh" className="scroll-mt-32 pt-8"><h2 className="h3">Lịch trình tham khảo</h2>
              {d.itinerary?.length ? <ol className="mt-3 border-l-2 border-primary-light pl-4">{d.itinerary.map(([t, a]: [string, string]) => <li key={t + a} className="py-2"><strong>{t}</strong><br />{a}</li>)}</ol> : <p className="text-muted">Chưa công bố.</p>}
            </section>
            <section id="dieu-kien" className="scroll-mt-32 pt-8"><h2 className="h3">Điều kiện tham gia</h2><Markdown source={d.conditions || 'Chưa công bố.'} /></section>
            <section id="cau-hoi" className="scroll-mt-32 pt-8"><h2 className="h3">Câu hỏi thường gặp</h2>
              {d.faqs?.length ? d.faqs.map(([q, a]: [string, string]) => <details key={q} className="card mt-3"><summary className="min-h-9 cursor-pointer font-medium">{q}</summary><p className="mt-2">{a}</p></details>) : <p className="text-muted">Chưa có câu hỏi.</p>}
            </section>
          </div>
          <aside className="card h-fit lg:sticky lg:top-20">
            <p className="text-sm text-muted">Chi phí</p>
            <p className="h3">{d.priceAmount && d.priceApproved ? `${new Intl.NumberFormat('vi-VN').format(d.priceAmount)} đ` : 'Yêu cầu báo giá'}</p>
            <dl className="mt-4 text-sm">{info.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line py-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
            <Link href={href} className="btn-primary mt-4 w-full" data-cta="program_quote">Trao đổi về chương trình</Link>
          </aside>
        </div>
      </div>
      {related.length > 0 && <Section title="Chương trình cùng nhóm" soft><div className="grid-cards">{related.map((r) => <EntryCard key={r.id} item={r} />)}</div></Section>}
      <ViewEvent name="view_program" slug={slug} />
    </>
  );
}
