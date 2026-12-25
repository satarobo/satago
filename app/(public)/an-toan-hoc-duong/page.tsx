import type { Metadata } from 'next';
import { StaticPage } from '@/components/static-page';
import { getPublished } from '@/lib/entries';
import { entryMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  return entryMetadata(await getPublished('page', 'an-toan-hoc-duong'), '/an-toan-hoc-duong');
}
export default function Page() {
  return <StaticPage namespace="page" slug="an-toan-hoc-duong" />;
}
