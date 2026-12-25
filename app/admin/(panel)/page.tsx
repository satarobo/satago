import { desc, eq, sql } from 'drizzle-orm';
import Link from 'next/link';
import { flat, type SearchParams } from '@/components/filters';
import { Denied, guard, Panel, Table, Title } from '@/components/admin';
import { PIPELINE } from '@/config/business';
import { db } from '@/db/client';
import { agentRuns, entries, experiments, findings, keywords, leads, lessons, proposals } from '@/db/schema';
import { addDays, day, kpis } from '@/lib/metrics';
import { requireActor } from '@/lib/session';
import { formatDate, formatNumber } from '@/lib/text';

export default async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!guard(actor, 'dashboard.read')) return <Denied />;
  const p = await flat(searchParams);
  const origin = p.origin === 'test' ? 'test' : 'real';
  const days = [7, 30, 90].includes(Number(p.days)) ? Number(p.days) : 30;
  const custom = /^\d{4}-\d{2}-\d{2}$/.test(p.from ?? '') && /^\d{4}-\d{2}-\d{2}$/.test(p.to ?? '');
  const to = custom ? addDays(new Date(p.to!), 1) : addDays(new Date(), 1);
  const from = custom ? new Date(p.from!) : addDays(to, -days);
  const k = await kpis(from, to, origin);
  const count = sql<number>`count(*)::int`;
  const [kw] = await db.select({ total: count, measured: sql<number>`count(volume)::int`, scored: sql<number>`count(*) filter (where status = 'SCORED')::int` }).from(keywords);
  const content = await db.select({ kind: entries.kind, origin: entries.origin, total: count, live: sql<number>`count(published_revision_id)::int` }).from(entries).groupBy(entries.kind, entries.origin).orderBy(entries.kind);
  const agents = await db.select({ code: agentRuns.agentCode, runs: count, accepted: sql<number>`count(*) filter (where review_status='accepted')::int`, failed: sql<number>`count(*) filter (where status='failed')::int`, cost: sql<number>`coalesce(sum(cost_usd),0)` })
    .from(agentRuns).where(eq(agentRuns.origin, origin)).groupBy(agentRuns.agentCode).orderBy(agentRuns.agentCode);
  const loop = await db.select({ status: experiments.status, n: count }).from(experiments).where(eq(experiments.origin, origin)).groupBy(experiments.status);
  const [open] = await db.select({ n: count }).from(findings).where(sql`status = 'open' and data_origin = ${origin}`);
  const history = await db.select().from(lessons).where(eq(lessons.origin, origin)).orderBy(desc(lessons.createdAt)).limit(5);
  const ideas = await db.select().from(proposals).orderBy(desc(proposals.createdAt)).limit(5);
  const pipeline = await db.select({ status: leads.status, n: count }).from(leads).where(eq(leads.origin, origin)).groupBy(leads.status);
  const first = await db.select({ channel: sql<string>`coalesce(first_touch->>'channel','unknown')`, n: count }).from(leads).where(sql`data_origin = ${origin} and created_at >= ${from.toISOString()} and created_at < ${to.toISOString()}`).groupBy(sql`1`);
  const period = `${formatDate(from)} – ${formatDate(addDays(to, -1))}`;
  const tile = (label: string, value: string, source: string) => <div key={label} className="card"><p className="text-sm text-muted">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted">{source}</p></div>;
  const site = `Website tự đo · ${period}`;
  const gsc = k.search ? `Search Console (${origin === 'test' ? 'kiểm thử' : 'tệp nhập'}) · đến ${formatDate(k.search.lastDay)}` : 'Google Search Console: chưa kết nối / chưa nhập';
  return (
    <>
      <Title>Tổng quan</Title>
      <form className="card mb-6 flex flex-wrap items-end gap-3">
        <label><span className="label">Nguồn dữ liệu</span><select name="origin" className="input" defaultValue={origin}><option value="real">Dữ liệu thật</option><option value="test">Dữ liệu kiểm thử</option></select></label>
        <label><span className="label">Khoảng</span><select name="days" className="input" defaultValue={String(days)}><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option></select></label>
        <label><span className="label">Từ ngày (tuỳ chọn)</span><input type="date" name="from" className="input" defaultValue={custom ? p.from : ''} /></label>
        <label><span className="label">Đến ngày</span><input type="date" name="to" className="input" defaultValue={custom ? p.to : ''} max={day(new Date())} /></label>
        <button className="btn-primary">Xem</button>
      </form>
      {origin === 'test' && <p className="mb-4 rounded-lg bg-accent p-3 font-semibold">Đang xem DỮ LIỆU KIỂM THỬ — không phản ánh kết quả thật.</p>}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tile('Lượt hiển thị', formatNumber(k.search?.impressions), gsc)}
        {tile('Lượt nhấp', formatNumber(k.search?.clicks), gsc)}
        {tile('Tỷ lệ nhấp', k.search?.ctr == null ? 'Chưa kết nối' : `${formatNumber(k.search.ctr * 100, 2)}%`, gsc)}
        {tile('Vị trí trung bình', formatNumber(k.search?.position, 1), gsc)}
        {tile('Lượt xem trang', formatNumber(k.views), site)}
        {tile('Phiên truy cập', formatNumber(k.sessions), site)}
        {tile('Bấm nút kêu gọi', formatNumber(k.ctaClicks), site)}
        {tile('Đọc 75% bài', formatNumber(k.scroll75), site)}
        {tile('Bắt đầu / lỗi biểu mẫu', `${k.formStarts} / ${k.formErrors}`, site)}
        {tile('Khách mới', formatNumber(k.leads), `CRM · ${period}`)}
        {tile('Khách đủ điều kiện', formatNumber(k.qualified), `CRM · ${period}`)}
        {tile('Tỷ lệ chuyển đổi', k.conversion == null ? 'Chưa đủ dữ liệu' : `${formatNumber(k.conversion * 100, 2)}%`, 'Khách / phiên truy cập')}
      </div>
      <p className="mb-4 text-sm text-muted">Google Analytics 4: chưa kết nối.</p>
      <Panel title="Theo kênh"><Table head={['Kênh', 'Lượt xem', 'Khách (chạm cuối)', 'Khách (chạm đầu)']} empty={!k.channels.length}>
        {k.channels.map((c) => <tr key={c.channel}><td>{c.channel}</td><td>{c.views}</td><td>{c.leads}</td><td>{first.find((f) => f.channel === c.channel)?.n ?? 0}</td></tr>)}</Table></Panel>
      <div className="grid gap-x-6 xl:grid-cols-2">
        <Panel title="SEO và từ khóa"><p>{kw.total} từ khóa · {kw.scored} đã chấm đủ yếu tố · {kw.measured} có lượng tìm kiếm đo được.</p><Link className="underline" href="/admin/seo">Mở SEO Center</Link></Panel>
        <Panel title="Vòng phản hồi"><p>{open.n} vấn đề đang mở · {loop.map((l) => `${l.status}: ${l.n}`).join(' · ') || 'chưa có thử nghiệm'}</p><Link className="underline" href="/admin/seo?tab=loop">Xem chi tiết</Link></Panel>
        <Panel title="Bài viết và sản phẩm"><Table head={['Loại', 'Nguồn', 'Tổng', 'Đang công khai']}>{content.map((c) => <tr key={c.kind + c.origin}><td>{c.kind}</td><td>{c.origin === 'real' ? 'Thật' : 'Mẫu'}</td><td>{c.total}</td><td>{c.live}</td></tr>)}</Table></Panel>
        <Panel title="Phễu khách hàng"><Table head={['Bước', 'Số khách']} empty={!pipeline.length}>{Object.entries(PIPELINE).filter(([s]) => pipeline.some((x) => x.status === s)).map(([s, l]) => <tr key={s}><td>{l}</td><td>{pipeline.find((x) => x.status === s)!.n}</td></tr>)}</Table></Panel>
        <Panel title="Hiệu quả và chi phí agent"><Table head={['Agent', 'Lượt chạy', 'Được chấp nhận', 'Lỗi', 'Chi phí (USD)']} empty={!agents.length}>{agents.map((a) => <tr key={a.code}><td>{a.code}</td><td>{a.runs}</td><td>{a.accepted}</td><td>{a.failed}</td><td>{formatNumber(Number(a.cost), 4)}</td></tr>)}</Table></Panel>
        <Panel title="Đề xuất nâng cấp">{ideas.length ? <ul className="list-disc pl-5">{ideas.map((i) => <li key={i.id}>{i.title} — <em>{i.status}</em></li>)}</ul> : <p className="text-muted">Chưa có.</p>}</Panel>
        <Panel title="Bài học từ thử nghiệm">{history.length ? <ul className="list-disc pl-5 text-sm">{history.map((h) => <li key={h.id}>{formatDate(h.createdAt)} — {h.text}</li>)}</ul> : <p className="text-muted">Chưa có.</p>}</Panel>
      </div>
    </>
  );
}
