import type { Metadata } from 'next';
import { StaticPage } from '@/components/static-page';
import { getPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata(await getPublished('job', slug), `/tuyen-dung/${slug}`);
}
export default async function Page({ params }: Props) {
  return <StaticPage namespace="job" slug={(await params).slug} parents={[['Tuyển dụng', '/tuyen-dung']]} />;
}
