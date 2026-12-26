import type { Metadata } from 'next';
import { Contact } from '@/components/contact';
import type { SearchParams } from '@/components/filters';

export const metadata: Metadata = { title: 'Hợp tác cùng SataGo', alternates: { canonical: '/hop-tac' } };
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Contact page="hop-tac" title="Hợp tác cùng SataGo" lead="Dành cho điểm đến, đơn vị giáo dục và đối tác dịch vụ." crumb="Hợp tác" searchParams={searchParams} role="partner" />;
}
