import type { Metadata } from 'next';
import { Contact } from '@/components/contact';
import type { SearchParams } from '@/components/filters';
import { COMPANY } from '@/config/business';

export const metadata: Metadata = { title: 'Liên hệ SataGo', alternates: { canonical: '/lien-he' } };
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Contact page="lien-he" title="Liên hệ SataGo" lead="Gọi điện, gửi email hoặc để lại nhu cầu qua biểu mẫu." crumb="Liên hệ" searchParams={searchParams} role="">
      <address className="card mb-6 grid gap-2 not-italic">
        <p className="font-semibold">{COMPANY.legalName}</p>
        <p>Điện thoại: <a className="underline" href={COMPANY.phoneHref}>{COMPANY.phone}</a></p>
        <p>Email: <a className="underline" href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></p>
        <p>Địa chỉ: {COMPANY.address}</p>
      </address>
    </Contact>
  );
}
