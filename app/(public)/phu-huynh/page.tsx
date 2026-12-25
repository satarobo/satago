import type { Metadata } from 'next';
import { getPublished } from '@/lib/entries';
import { Audience } from '@/components/audience';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPublished('landing', 'phu-huynh');
  return { title: page?.data.metaTitle || page?.data.title, description: page?.data.metaDescription || page?.data.summary, alternates: { canonical: '/phu-huynh' } };
}
export default function Page() {
  return <Audience role="parent" />;
}
