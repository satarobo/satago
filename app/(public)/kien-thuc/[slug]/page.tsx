import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { headings, Markdown } from '@/components/markdown';
import { ViewEvent } from '@/components/tracker';
import { Breadcrumb, CtaBand, Empty, EntryCard, Hero, JsonLd, SampleBadge, Section } from '@/components/ui';
import { KNOWLEDGE_CATEGORIES, SITE } from '@/config/business';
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
        <Hero title={d.title} lead={d.summary}><span className="badge">{category}</span></Hero>
        <div className="wrap"><Breadcrumb items={[['Kiến thức', '/kien-thuc'], [d.title]]} /><Markdown source={d.body} /></div>
        <Section title="Bài trong cụm">{list.length ? <div className="grid-cards">{list.map((a) => <EntryCard key={a.id} item={a} />)}</div> : <Empty>Bài viết đang được biên soạn.</Empty>}</Section>
        <ViewEvent name="view_hub" slug={slug} />
      </>
    );
  }
  const all = await listPublished(['article']);
  const related = [...all.filter((a) => d.related?.includes(a.slug)), ...all.filter((a) => a.id !== item.id && !d.related?.includes(a.slug) && (a.data.topic === d.topic || a.data.category === d.category))].slice(0, 4);
  const toc = headings(d.body);
  const cta = { label: d.ctaLabel || 'Trao đổi với SataGo', href: /^\/(?!\/)[^\\]*$/.test(d.ctaHref ?? '') ? d.ctaHref : '/tu-van' };
  return (
    <>
      <div className="wrap">
        <Breadcrumb items={[['Kiến thức', '/kien-thuc'], [d.title]]} />
        <header className="border-b border-line pb-6">
          <span className="badge">{category}</span> <SampleBadge origin={item.origin} />
          <h1 className="h1 mt-3 max-w-3xl">{d.title}</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted">{d.summary}</p>
          <p className="mt-2 text-sm text-muted">Cập nhật {formatDate(item.updatedAt)} · Kiểm duyệt: {d.reviewerName || '—'}</p>
        </header>
        <div className="grid gap-8 py-6 lg:grid-cols-[1fr_280px]">
          <article data-article>
            <Markdown source={d.body} />
            <section className="mt-8"><h2 className="h3">Nguồn tham khảo</h2><ul className="list-disc pl-6 text-sm">{(d.sources ?? []).map(([t, u]: [string, string]) => <li key={t + u}>{/^https:\/\//.test(u) ? <a className="underline" href={u} rel="noopener nofollow" target="_blank">{t}</a> : `${t}${u.startsWith('kho:') ? ' (tài liệu nội bộ)' : ` — ${u}`}`}</li>)}</ul></section>
          </article>
          <aside className="order-first h-fit lg:order-none lg:sticky lg:top-20">
            {toc.length > 0 && <nav aria-label="Mục lục" className="card"><p className="font-semibold">Mục lục</p><ul className="mt-2 text-sm">{toc.map((h) => <li key={h.id}><a className="inline-block py-1 hover:underline" href={`#${h.id}`}>{h.text}</a></li>)}</ul></nav>}
            <Link href={cta.href} className="btn-primary mt-4 w-full text-center" data-cta="article_cta">{cta.label}</Link>
          </aside>
        </div>
      </div>
      {related.length > 0 && <Section title="Bài liên quan" soft><div className="grid-cards">{related.map((a) => <EntryCard key={a.id} item={a} />)}</div></Section>}
      <CtaBand title="Cần SataGo hỗ trợ thiết kế hoạt động?" href={cta.href} label={cta.label} />
      {item.origin === 'real' && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'Article', headline: d.title, description: d.summary, datePublished: item.publishedAt, dateModified: item.updatedAt, author: { '@type': 'Organization', name: SITE.name }, mainEntityOfPage: `${siteUrl()}/kien-thuc/${slug}` }} />}
      <ViewEvent name="view_article" slug={slug} />
    </>
  );
}
