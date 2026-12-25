import type { Metadata } from 'next';
import { flat, type SearchParams } from '@/components/filters';
import { Markdown } from '@/components/markdown';
import { Breadcrumb, Empty, Hero, JsonLd } from '@/components/ui';
import { searchPublished } from '@/lib/entries';

export const metadata: Metadata = { title: 'Hỏi đáp', alternates: { canonical: '/hoi-dap' } };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const p = await flat(searchParams);
  const faqs = await searchPublished(p.q ?? '', ['faq']);
  return (
    <>
      <Hero title="Hỏi đáp"><form action="/hoi-dap" className="flex max-w-xl gap-2"><input name="q" aria-label="Tìm câu hỏi" className="input" defaultValue={p.q} placeholder="Tìm câu hỏi" /><button className="btn-primary">Tìm</button></form></Hero>
      <div className="wrap max-w-3xl pb-12"><Breadcrumb items={[['Hỏi đáp']]} />
        {faqs.length ? faqs.map((f) => <details key={f.id} className="card mt-3"><summary className="min-h-9 cursor-pointer font-semibold">{f.data.title}</summary><Markdown source={f.data.body} /></details>) : <Empty>Không tìm thấy câu hỏi phù hợp.</Empty>}
      </div>
      {!p.q && faqs.length > 0 && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.data.title, acceptedAnswer: { '@type': 'Answer', text: f.data.body } })) }} />}
    </>
  );
}
