import Link from 'next/link';
import { CtaBand, EntryCard, Section } from '@/components/ui';
import { DURATIONS, GRADE_BANDS, REGIONS, SITE, THEMES } from '@/config/business';
import { listPublished } from '@/lib/entries';

const PERSONAS: [string, string, string, string][] = [
  ['Ban giám hiệu', 'Chương trình theo khối lớp, có mục tiêu và quy trình rõ ràng.', '/nha-truong', 'Nhận đề xuất chương trình theo khối lớp'],
  ['Giáo viên', 'Khung lịch trình và checklist để chuẩn bị chuyến đi.', '/tu-van?role=teacher', 'Nhận khung lịch trình và checklist'],
  ['Phụ huynh', 'Hiểu con sẽ làm gì, ai quản lý và liên hệ ai.', '/phu-huynh', 'Tìm hiểu hoạt động và quy trình quản lý'],
  ['Du khách, đoàn thể', 'Thiết kế lịch trình gắn kết theo nhu cầu.', '/tu-van?role=other', 'Yêu cầu tư vấn lịch trình'],
];

export default async function Home() {
  const [items, articles] = [await listPublished(['category', 'program', 'destination']), (await listPublished(['article'])).slice(0, 3)];
  const categories = items.filter((i) => i.kind === 'category');
  const programs = items.filter((i) => i.kind === 'program' && i.data.featured).slice(0, 3);
  const destinations = items.filter((i) => i.kind === 'destination' && i.data.featured).slice(0, 3);
  const select = (name: string, label: string, map: Record<string, string>) => (
    <label className="block"><span className="label">{label}</span><select name={name} className="input"><option value="">Tất cả</option>{Object.entries(map).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  );
  return (
    <>
      <section className="border-b border-line bg-soft">
        <div className="wrap py-12 md:py-20">
          <p className="font-semibold text-primary">{SITE.descriptor}</p>
          <h1 className="h1 mt-2 max-w-3xl">{SITE.bigIdea}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{SITE.slogan}. {SITE.promise}.</p>
          <form action="/chuong-trinh" className="card mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="home-search">
            {select('grade', 'Khối lớp', GRADE_BANDS)}{select('theme', 'Chủ đề', THEMES)}{select('region', 'Khu vực', REGIONS)}{select('duration', 'Thời lượng', DURATIONS)}
            <button className="btn-primary self-end" data-event="search_submit">Tìm chương trình</button>
          </form>
        </div>
      </section>
      <Section title="Bạn đang tìm gì?">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PERSONAS.map(([who, text, href, cta]) => (
            <div key={who} className="card flex flex-col gap-3"><h3 className="h3">{who}</h3><p className="text-sm text-muted">{text}</p><Link href={href} className="btn-outline mt-auto text-center text-sm" data-cta={cta}>{cta}</Link></div>
          ))}
        </div>
      </Section>
      {categories.length > 0 && <Section title="Nhóm chương trình" soft><div className="grid-cards">{categories.map((c) => <EntryCard key={c.id} item={c} />)}</div></Section>}
      {programs.length > 0 && <Section title="Ý tưởng chương trình nổi bật"><div className="grid-cards">{programs.map((c) => <EntryCard key={c.id} item={c} />)}</div></Section>}
      {destinations.length > 0 && <Section title="Điểm đến" soft><div className="grid-cards">{destinations.map((c) => <EntryCard key={c.id} item={c} />)}</div></Section>}
      <Section title="Học trước, trong và sau chuyến đi" lead="Một chuyến đi trở thành bài học khi có mục tiêu, nhiệm vụ và cách ghi nhận kết quả.">
        <ol className="grid gap-6 md:grid-cols-3">
          {[['Trước', 'Nêu mục tiêu, chuẩn bị câu hỏi, thông báo lịch trình và quy tắc.'], ['Trong', 'Quan sát, hỏi, làm thử theo nhóm với người phụ trách rõ ràng.'], ['Sau', 'Phản tư, trình bày sản phẩm, ghi nhận phản hồi để cải tiến.']].map(([t, d], i) => (
            <li key={t} className="card"><span className="badge">Bước {i + 1}</span><h3 className="h3 mt-3">{t} chuyến đi</h3><p className="mt-2 text-sm text-muted">{d}</p></li>
          ))}
        </ol>
      </Section>
      <Section title="Quy trình cùng SataGo" soft>
        <ol className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {['Trao đổi nhu cầu', 'Đề xuất chương trình', 'Khảo sát & đánh giá rủi ro', 'Tổ chức có giám sát', 'Phản hồi & cải tiến'].map((s, i) => <li key={s} className="card"><strong className="text-primary">{i + 1}.</strong> {s}</li>)}
        </ol>
        <p className="mt-4 text-sm"><Link className="underline" href="/an-toan-hoc-duong">Xem cách SataGo tiếp cận an toàn</Link> · <Link className="underline" href="/guidego">GuideGo: đang lập kế hoạch</Link></p>
      </Section>
      {articles.length > 0 && <Section title="Kiến thức mới"><div className="grid-cards">{articles.map((c) => <EntryCard key={c.id} item={c} />)}</div></Section>}
      <CtaBand title="Kể cho SataGo nghe nhu cầu của thầy cô và ba mẹ" href="/tu-van" label="Gửi yêu cầu tư vấn" />
    </>
  );
}
