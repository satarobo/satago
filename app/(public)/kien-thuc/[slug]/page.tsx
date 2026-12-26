import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { headings, Markdown } from '@/components/markdown';
import { ArticleCard, Cover, readingMinutes } from '@/components/article';
import { GiftCard, GiftPopup } from '@/components/gift';
import { ViewEvent } from '@/components/tracker';
import { Breadcrumb, Empty, EntryCard, Hero, JsonLd, Photo, SampleBadge, Section } from '@/components/ui';
import { KNOWLEDGE_CATEGORIES, SITE } from '@/config/business';
import { coverSrc } from '@/config/images';
import { findRedirect, getPublished, listPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';
import { siteUrl } from '@/lib/settings';
import { formatDate } from '@/lib/text';

type Props = { params: Promise<{ slug: string }> };
const articlesOf = async (topic: string) => (await listPublished(['article'])).filter((a) => a.data.topic === topic);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await getPublished('knowledge', slug);
  // Cụm chủ đề quá mỏng (chưa đủ 2 bài) thì không cho lập chỉ mục.
  const thin = item?.kind === 'topic' && (await articlesOf(slug)).length < 2;
  return entryMetadata(item, `/kien-thuc/${slug}`, { noindex: thin });
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const item = await getPublished('knowledge', slug);
  if (!item) {
    const r = await findRedirect(`/kien-thuc/${slug}`);
    if (r) permanentRedirect(r.toPath);
    notFound();
  }
  const d = item.data;
  const category = (KNOWLEDGE_CATEGORIES as Record<string, string>)[d.category] ?? d.category;
  if (item.kind === 'topic') {
    const list = await articlesOf(slug);
    return (
      <>
        <Hero title={d.title} lead={d.summary} image={coverSrc(slug, d)}><span className="badge">{category}</span></Hero>
        <div className="wrap"><Breadcrumb items={[['Kiến thức', '/kien-thuc'], [d.title]]} /><Markdown source={d.body} /></div>
        <Section title="Bài trong cụm">{list.length ? <div className="grid-cards">{list.map((a) => <EntryCard key={a.id} item={a} />)}</div> : <Empty>Bài viết đang được biên soạn.</Empty>}</Section>
        <ViewEvent name="view_hub" slug={slug} />
      </>
    );
  }
  const all = await listPublished(['article']);
  const related = [...all.filter((a) => d.related?.includes(a.slug)), ...all.filter((a) => a.id !== item.id && !d.related?.includes(a.slug) && (a.data.topic === d.topic || a.data.category === d.category))].slice(0, 3);
  const toc = headings(d.body);
  // Ảnh giữa bài đặt trước đề mục thứ ba (chỉ khi bài có ảnh này).
  const sections = String(d.body ?? '').split(/^(?=## )/m);
  const cut = Math.min(sections.length - 1, sections[0].startsWith('## ') ? 2 : 3);
  const cover = coverSrc(slug, d);
  const cta = { label: d.ctaLabel || 'Trao đổi với SataGo', href: /^\/(?!\/)[^\\]*$/.test(d.ctaHref ?? '') ? d.ctaHref : '/tu-van' };
  const faq: [string, string][] = d.faq ?? [];
  const contents = [...toc, ...(faq.length ? [{ id: 'cau-hoi-thuong-gap', text: 'Câu hỏi thường gặp' }] : []), { id: 'nguon-tham-khao', text: 'Nguồn tham khảo' }];
  return (
    <>
      <div className="wrap">
        <Breadcrumb items={[['Kiến thức', '/kien-thuc'], [d.title]]} />
        <article data-article className="mx-auto max-w-[780px] pb-10">
          <header>
            <h1 className="h1">{d.title}</h1>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span>Tác giả: Ban biên tập SataGo</span><span>Đăng: {formatDate(item.publishedAt)}</span><span>Cập nhật: {formatDate(item.updatedAt)}</span>
              <span>{readingMinutes(d)} phút đọc</span><span>Kiểm duyệt: {d.reviewerName || '—'}</span>
            </p>
            <p className="mt-2 flex flex-wrap gap-2"><Link href={`/kien-thuc?category=${d.category}`} className="badge">{category}</Link><SampleBadge origin={item.origin} /></p>
          </header>
          <div className="mt-5"><Cover slug={slug} data={d} hero /></div>
          <p className="mt-5 rounded-r-xl border-l-4 border-accent bg-soft p-4"><strong>Trả lời nhanh: </strong>{d.quickAnswer || d.summary}</p>
          <nav aria-label="Mục lục" className="card mt-5"><p className="font-semibold">Mục lục</p><ol className="mt-2 list-decimal pl-5 text-sm">{contents.map((h) => <li key={h.id}><a className="inline-block py-1 text-primary underline" href={`#${h.id}`}>{h.text}</a></li>)}</ol></nav>
          {d.imageId2 && cut > 0 ? <><Markdown source={sections.slice(0, cut).join('')} /><Photo src={`/api/media/${d.imageId2}`} alt={`Ảnh minh họa: ${d.title}`} className="my-6 aspect-[16/9] rounded-[20px]" /><Markdown source={sections.slice(cut).join('')} /></> : <Markdown source={d.body} />}
          {faq.length > 0 && <section className="prose-s"><h2 id="cau-hoi-thuong-gap">Câu hỏi thường gặp</h2>{faq.map(([q, a]) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}</section>}
          <section className="prose-s"><h2 id="nguon-tham-khao">Nguồn tham khảo</h2><ul>{(d.sources ?? []).map(([t, u]: [string, string]) => <li key={t + u}>{/^https:\/\//.test(u) ? <a href={u} rel="noopener nofollow" target="_blank">{t}</a> : `${t}${u.startsWith('kho:') ? ' (tài liệu nội bộ)' : ` — ${u}`}`}</li>)}</ul></section>
          <aside className="mt-8 rounded-2xl border border-line bg-soft p-6"><p className="h3">Muốn SataGo cùng thiết kế chuyến đi?</p><p className="mt-1 text-sm text-muted">Nói cho chúng tôi độ tuổi, số học sinh và mục tiêu học tập.</p><Link href={cta.href} className="btn-primary mt-4" data-cta="article_cta">{cta.label}</Link></aside>
          <GiftCard />
        </article>
      </div>
      <GiftPopup />
      {related.length > 0 && <Section title="Bài liên quan" soft><div className="grid-cards">{related.map((a) => <ArticleCard key={a.id} item={a} />)}</div></Section>}
      {item.origin === 'real' && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Article', headline: d.title, description: d.summary, ...(cover ? { image: siteUrl() + cover } : {}), datePublished: item.publishedAt, dateModified: item.updatedAt, author: { '@type': 'Organization', name: SITE.name }, mainEntityOfPage: `${siteUrl()}/kien-thuc/${slug}` }} />}
      <ViewEvent name="view_article" slug={slug} />
    </>
  );
}
