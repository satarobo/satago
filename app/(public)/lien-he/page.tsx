import type { Metadata } from 'next';
import { Contact } from '@/components/contact';
import type { SearchParams } from '@/components/filters';

export const metadata: Metadata = { title: 'Liên hệ SataGo', alternates: { canonical: '/lien-he' } };
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Contact page="lien-he" title="Liên hệ SataGo" lead="Hotline, email và địa chỉ chính thức sẽ công bố sau khi xác minh. Hiện vui lòng gửi qua biểu mẫu." crumb="Liên hệ" searchParams={searchParams} role="" />;
}
