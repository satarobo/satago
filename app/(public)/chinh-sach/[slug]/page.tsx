import type { Metadata } from 'next';
import { StaticPage } from '@/components/static-page';
import { getPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return entryMetadata(await getPublished('policy', slug), `/chinh-sach/${slug}`);
}
export default async function Page({ params }: Props) {
  return <StaticPage namespace="policy" slug={(await params).slug} parents={[]} />;
}
