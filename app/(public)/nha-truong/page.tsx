import type { Metadata } from 'next';
import { Audience } from '@/components/audience';

export const metadata: Metadata = { title: 'Thiết kế hành trình trải nghiệm theo mục tiêu học tập', alternates: { canonical: '/nha-truong' } };
export default function Page() {
  return <Audience role="school" />;
}
