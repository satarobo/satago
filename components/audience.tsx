import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PAGE_IMAGES, staticImage } from '@/config/images';
import { getPublished, listPublished } from '@/lib/entries';
import { Breadcrumb, CtaBand, EntryCard, Hero, Icon, Section } from './ui';

const PAGES = { school: { slug: 'nha-truong', crumb: 'Nhà trường' }, parent: { slug: 'phu-huynh', crumb: 'Phụ huynh' } } as const;

/** Nội dung lấy từ CMS (loại “Trang đích”). */
export async function Audience({ role }: { role: 'school' | 'parent' }) {
  const page = await getPublished('landing', PAGES[role].slug);
  if (!page) notFound();
  const d = page.data;
  const all = await listPublished(['program']);
  const programs = (d.programs ?? []).flatMap((slug: string) => all.filter((p) => p.slug === slug));
  const href = `/tu-van?role=${role}`;
  const cards = (list: [string, string][] = [], icons = ['compass', 'shield', 'chat']) => <div className="grid gap-6 md:grid-cols-3">{list.map(([t, x], i) => <div key={t} className="card lift"><Icon name={icons[i % icons.length]} className="mb-3 h-16 w-16" /><h3 className="h3">{t}</h3><p className="mt-2 text-sm text-muted">{x}</p></div>)}</div>;
  return (
    <>
      <Hero title={d.title} lead={d.summary} image={staticImage(PAGE_IMAGES[PAGES[role].slug])}><Link href={href} className="btn-primary" data-cta={d.ctaLabel}>{d.ctaLabel}</Link></Hero>
      <div className="wrap"><Breadcrumb items={[[PAGES[role].crumb]]} /></div>
      <Section title="Điều SataGo tập trung">{cards(d.needs)}</Section>
      {d.steps?.length > 0 && <Section title={d.stepsTitle} soft>{cards(d.steps, ['leaf', 'book', 'idea'])}</Section>}
      {programs.length > 0 && <Section title="Ý tưởng chương trình"><div className="grid-cards">{programs.map((p: (typeof all)[number]) => <EntryCard key={p.id} item={p} />)}</div></Section>}
      <Section title="An toàn là quy trình"><p className="max-w-2xl">Khảo sát, đánh giá rủi ro, phân vai và xác nhận đi/hoãn trước khi xuất phát. <Link className="underline" href="/an-toan-hoc-duong">Đọc chi tiết</Link>.</p></Section>
      <CtaBand title={d.summary} href={href} label={d.ctaLabel} />
    </>
  );
}
