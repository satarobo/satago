import type { Metadata } from 'next';
import { Audience } from '@/components/audience';

export const metadata: Metadata = { title: 'Cùng con khám phá thế giới thực', alternates: { canonical: '/phu-huynh' } };
export default function Page() {
  return <Audience role="parent" />;
}
