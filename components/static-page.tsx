import { notFound } from 'next/navigation';
import { coverSrc, PAGE_IMAGES, staticImage } from '@/config/images';
import { getPublished } from '@/lib/entries';
import { Markdown } from './markdown';
import { Breadcrumb, CtaBand, Hero, SampleBadge } from './ui';

export async function StaticPage({ namespace, slug, parents = [] }: { namespace: 'page' | 'policy' | 'job'; slug: string; parents?: [string, string][] }) {
  const item = await getPublished(namespace, slug);
  if (!item) notFound();
  const d = item.data;
  return (
    <>
      <Hero title={d.title} lead={d.summary} image={d.imageId ? coverSrc(slug, d) : PAGE_IMAGES[slug] && staticImage(PAGE_IMAGES[slug])}><SampleBadge origin={item.origin} />{d.policyVersion && <span className="badge ml-2">Phiên bản {d.policyVersion}</span>}</Hero>
      <div className="wrap pb-12"><Breadcrumb items={[...parents, [d.title]]} />
        {(d.location || d.deadline) && <p className="text-muted">{[d.location, d.deadline && `Hạn nộp ${d.deadline}`].filter(Boolean).join(' · ')}</p>}
        <Markdown source={d.body} />
      </div>
      <CtaBand title="Bạn cần trao đổi thêm?" href="/tu-van" label="Gửi yêu cầu tư vấn" />
    </>
  );
}
