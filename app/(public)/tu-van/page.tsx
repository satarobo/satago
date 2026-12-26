import type { Metadata } from 'next';
import { Contact } from '@/components/contact';
import type { SearchParams } from '@/components/filters';

export const metadata: Metadata = { title: 'Gửi yêu cầu tư vấn', alternates: { canonical: '/tu-van' } };
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Contact page="tu-van" title="Gửi yêu cầu tư vấn" lead="SataGo sẽ liên hệ theo kênh bạn chọn." crumb="Tư vấn" searchParams={searchParams} role="" />;
}
