import Link from 'next/link';
import { listPublished } from '@/lib/entries';
import { Breadcrumb, CtaBand, EntryCard, Hero, Section } from './ui';

const CONTENT = {
  school: { crumb: 'Nhà trường', title: 'Thiết kế hành trình trải nghiệm theo mục tiêu học tập', lead: 'Dành cho ban giám hiệu và giáo viên.', cta: 'Nhận đề xuất theo khối lớp',
    needs: [['Mục tiêu gắn chương trình', 'Mỗi hoạt động nói rõ các em quan sát, làm và trình bày điều gì.'], ['Hồ sơ trước khi quyết định', 'Lịch trình, phân vai, đánh giá rủi ro và phương án thay thế.'], ['Đánh giá sau chuyến đi', 'Sản phẩm học tập, phản hồi của giáo viên và phụ huynh.']],
    grades: [['Lớp 1–3', 'Quan sát, gọi tên, phân loại.'], ['Lớp 4–5', 'Đặt câu hỏi, phỏng vấn ngắn, trình bày.'], ['Lớp 6–9', 'Nêu giả thuyết, thu thập, giải thích.']] },
  parent: { crumb: 'Phụ huynh', title: 'Cùng con khám phá thế giới thực', lead: 'Ba mẹ cần biết con sẽ làm gì, ai quản lý và liên hệ ai.', cta: 'Trao đổi với SataGo',
    needs: [['Con học được gì', 'Mục tiêu và nhiệm vụ phù hợp lứa tuổi.'], ['Ai chăm lo nhóm của con', 'Người phụ trách và đầu mối liên hệ được thông báo trước.'], ['Khi có thay đổi', 'Có bước quyết định đi, hoãn hoặc đổi phương án.']],
    grades: [['Trước chuyến đi', 'Cùng con chọn một câu hỏi.'], ['Trong chuyến đi', 'Giữ liên lạc qua đầu mối đã công bố.'], ['Sau chuyến đi', 'Nghe con kể và hỏi điều con ngạc nhiên.']] },
} as const;

export async function Audience({ role }: { role: 'school' | 'parent' }) {
  const c = CONTENT[role];
  const programs = (await listPublished(['program'])).filter((p) => !p.data.gradeBands?.includes('adult')).slice(0, 3);
  const href = `/tu-van?role=${role}`;
  const cards = (list: readonly (readonly [string, string])[]) => <div className="grid gap-6 md:grid-cols-3">{list.map(([t, d]) => <div key={t} className="card"><h3 className="h3">{t}</h3><p className="mt-2 text-sm text-muted">{d}</p></div>)}</div>;
  return (
    <>
      <Hero title={c.title} lead={c.lead}><Link href={href} className="btn-primary" data-cta={c.cta}>{c.cta}</Link></Hero>
      <div className="wrap"><Breadcrumb items={[[c.crumb]]} /></div>
      <Section title="Điều SataGo tập trung">{cards(c.needs)}</Section>
      <Section title={role === 'school' ? 'Theo khối lớp' : 'Đồng hành cùng con'} soft>{cards(c.grades)}</Section>
      {programs.length > 0 && <Section title="Ý tưởng chương trình"><div className="grid-cards">{programs.map((p) => <EntryCard key={p.id} item={p} />)}</div></Section>}
      <Section title="An toàn là quy trình"><p className="max-w-2xl">Khảo sát, đánh giá rủi ro, phân vai và xác nhận đi/hoãn trước khi xuất phát. <Link className="underline" href="/an-toan-hoc-duong">Đọc chi tiết</Link>.</p></Section>
      <CtaBand title={c.lead} href={href} label={c.cta} />
    </>
  );
}
