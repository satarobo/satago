import type { Metadata } from 'next';
import { StaticPage } from '@/components/static-page';
import { getPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return entryMetadata(await getPublished('page', 've-satago'), '/ve-satago');
}
export default function Page() {
  return <StaticPage namespace="page" slug="ve-satago" />;
}
