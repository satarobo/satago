import { and, desc, isNotNull, sql } from 'drizzle-orm';
import Link from 'next/link';
import { keywordImportAction, keywordScoreAction, loopAction, metricsImportAction, redirectAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, OriginBadge, Panel, Table, Tabs, Title } from '@/components/admin';
import { flat, type SearchParams } from '@/components/filters';
import { Pager } from '@/components/ui';
import { db } from '@/db/client';
import { keywords, redirects, revisions } from '@/db/schema';
import { DETECTOR_LABELS, METRIC_LABELS, TESTABLE } from '@/lib/feedback/detectors';
import { loopOverview } from '@/lib/feedback/loop';
import { clusters, listKeywords, opportunity } from '@/lib/keywords';
import { can } from '@/lib/rbac';
import { seoAudit } from '@/lib/seo-audit';
import { requireActor } from '@/lib/session';
import { formatDate } from '@/lib/text';

const TABS = { keywords: 'Kho từ khóa', clusters: 'Cụm & URL', calendar: 'Lịch đăng', loop: 'Vòng phản hồi', audit: 'Kiểm tra kỹ thuật', import: 'Nhập dữ liệu', redirects: 'Chuyển hướng' };

export default async function Seo({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!can(actor, 'seo.read')) return <Denied />;
  const p = await flat(searchParams);
  const tab = p.tab && p.tab in TABS ? p.tab : 'keywords';
  return (
    <>
      <Title actions={<a className="btn-sm min-h-11" href="/admin/export/keywords">Xuất CSV từ khóa</a>}>SEO Center</Title>
      <Tabs base="/admin/seo" tabs={TABS} current={tab} />
      {tab === 'keywords' && <Keywords p={p} edit={can(actor, 'seo.edit')} />}
      {tab === 'clusters' && <Clusters />}
      {tab === 'calendar' && <Calendar />}
      {tab === 'loop' && <Loop />}
      {tab === 'audit' && <Audit />}
      {tab === 'import' && <Import />}
      {tab === 'redirects' && <Redirects />}
    </>
  );
}

async function Keywords({ p, edit }: { p: Record<string, string | undefined>; edit: boolean }) {
  const list = await listKeywords({ q: p.q, channel: p.channel, page: Number(p.page) || 1 });
  const num = (v: number | null) => v ?? <span className="text-muted">chưa đo</span>;
  return (
    <div className="card">
      <form className="mb-3 flex flex-wrap gap-2"><input type="hidden" name="tab" value="keywords" />
        <input name="q" aria-label="Tìm từ khóa" placeholder="Tìm từ khóa" defaultValue={p.q} className="input max-w-xs" />
        <select name="channel" aria-label="Kênh" defaultValue={p.channel ?? ''} className="input w-auto"><option value="">Mọi kênh</option>{['SG01', 'SG02', 'SG03', 'SG04', 'SG05'].map((c) => <option key={c}>{c}</option>)}</select>
        <button className="btn-sm min-h-11">Lọc</button></form>
      <p className="mb-2 text-sm">{list.total} từ khóa. Lượng tìm kiếm và độ khó chỉ hiển thị khi có nguồn đo; điểm cơ hội chỉ tính khi đủ 5 yếu tố.</p>
      <Table head={['Từ khóa', 'Ý định', 'URL đích', 'Ưu tiên', 'Lượng tìm', 'Điểm cơ hội', 'Chấm / lên lịch']} empty={!list.rows.length}>
        {list.rows.map((k) => {
          const o = opportunity(k.factors);
          return <tr key={k.id}><td><strong>{k.term}</strong><br /><span className="text-muted">{k.group} {k.channel}</span></td><td>{k.intent}</td><td className="break-all">{k.targetUrl}</td><td>{k.priority}</td><td>{num(k.volume)}</td>
            <td>{o.score ?? <span className="badge">NEEDS_DATA {Math.round(o.coverage * 5)}/5</span>}</td>
            <td>{edit && <details><summary className="min-h-9 cursor-pointer underline">Sửa</summary>
              <ActionForm action={keywordScoreAction} className="mt-2 grid w-48 gap-1">
                <input type="hidden" name="id" value={k.id} />
                {([['relevance', 'Phù hợp'], ['intent', 'Ý định'], ['gap', 'Khoảng trống'], ['demand', 'Nhu cầu'], ['trend', 'Xu hướng']] as const).map(([n, l]) => <label key={n} className="flex items-center justify-between gap-2">{l}<input name={n} type="number" step="0.1" min="0" max="1" defaultValue={k.factors[n]} className="input w-20" /></label>)}
                <label>Ngày đăng<input type="date" name="plannedFor" defaultValue={k.plannedFor ?? ''} className="input" /></label>
                <button className="btn-sm">Lưu</button>
              </ActionForm></details>}</td></tr>;
        })}
      </Table>
      <Pager page={list.page} pages={list.pages} params={{ tab: 'keywords', q: p.q, channel: p.channel }} base="/admin/seo" />
    </div>
  );
}
async function Clusters() {
  const rows = await clusters();
  return <Panel title="Mỗi ý định một URL chuẩn"><p className="mb-2 text-sm text-muted">Nhiều kênh cùng trỏ một URL là bình thường; không tạo trang riêng cho từng kênh.</p>
    <Table head={['URL trụ cột', 'Số từ khóa', 'Kênh dùng']} empty={!rows.length}>{rows.map((r) => <tr key={r.cluster}><td>{r.cluster}</td><td>{r.n}</td><td>{r.channels}</td></tr>)}</Table></Panel>;
}
async function Calendar() {
  const planned = await db.select().from(keywords).where(isNotNull(keywords.plannedFor)).orderBy(keywords.plannedFor).limit(100);
  const scheduled = await db.select().from(revisions).where(and(sql`status = 'scheduled'`)).orderBy(revisions.scheduledAt);
  return (<>
    <Panel title="Kế hoạch theo từ khóa"><Table head={['Ngày', 'Từ khóa', 'URL']} empty={!planned.length}>{planned.map((k) => <tr key={k.id}><td>{formatDate(k.plannedFor)}</td><td>{k.term}</td><td>{k.targetUrl}</td></tr>)}</Table></Panel>
    <Panel title="Bài đã hẹn giờ xuất bản"><Table head={['Lúc', 'Tiêu đề']} empty={!scheduled.length}>{scheduled.map((r) => <tr key={r.id}><td>{formatDate(r.scheduledAt)}</td><td><Link className="underline" href={`/admin/preview/${r.id}`}>{r.data.title}</Link></td></tr>)}</Table></Panel>
  </>);
}
const op = (name: string, id: string, label: string) => <ActionForm action={loopAction} className="inline-block"><input type="hidden" name="op" value={name} /><input type="hidden" name="id" value={id} /><button className="btn-sm mr-1">{label}</button></ActionForm>;
async function Loop() {
  const { findings, experiments, lessons } = await loopOverview();
  return (<>
    <Panel title="Thu thập → Phân tích → Nhận diện">
      <ActionForm action={loopAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="op" value="analyze" />
        <label><span className="label">Nguồn</span><select name="origin" className="input"><option value="real">Dữ liệu thật</option><option value="test">Dữ liệu kiểm thử</option></select></label><button className="btn-primary">Phân tích ngay</button></ActionForm>
      <div className="mt-4"><Table head={['Loại', 'Đối tượng', 'Nội dung', 'Nguồn', '']} empty={!findings.length}>{findings.map((f) => <tr key={f.id}><td>{DETECTOR_LABELS[f.detector]}</td><td className="break-all">{f.subject}</td><td>{f.message}</td><td><OriginBadge origin={f.origin} /></td><td>{TESTABLE.includes(f.detector) ? op('propose', f.id, 'Đề xuất thử') : <span className="text-muted">Xử lý thủ công</span>}</td></tr>)}</Table></div>
    </Panel>
    <Panel title="Sổ thử nghiệm: đề xuất → thử → đo → giữ / khôi phục">
      <Table head={['Trang', 'Giả thuyết', 'Chỉ số', 'Thay đổi', 'Trạng thái', 'Nguồn', 'Thao tác']} empty={!experiments.length}>
        {experiments.map((e) => <tr key={e.id}><td className="break-all">{e.path}</td><td>{e.hypothesis}</td><td>{METRIC_LABELS[e.metric]}{e.result?.lift != null && <><br />{(e.result.lift * 100).toFixed(1)}%</>}</td>
          <td><details><summary className="cursor-pointer underline">Xem</summary>{Object.entries(e.changes).map(([k, v]) => <p key={k} className="max-w-xs whitespace-pre-wrap text-xs"><strong>{k}:</strong> {String(v)}</p>)}</details></td>
          <td>{e.status}</td><td><OriginBadge origin={e.origin} /></td>
          <td>{e.status === 'proposed' && <>{op('apply', e.id, 'Duyệt & áp dụng')}{op('reject', e.id, 'Từ chối')}</>}{e.status === 'running' && <>{op('measure', e.id, 'Đo kết quả')}{op('rollback', e.id, 'Khôi phục')}</>}{['kept', 'inconclusive'].includes(e.status) && op('rollback', e.id, 'Khôi phục')}</td></tr>)}
      </Table>
    </Panel>
    <Panel title="Bài học">{lessons.length ? <ul className="list-disc pl-5 text-sm">{lessons.map((l) => <li key={l.id}><OriginBadge origin={l.origin} /> {l.text}</li>)}</ul> : <p className="text-muted">Chưa có.</p>}</Panel>
  </>);
}
async function Audit() {
  const a = await seoAudit();
  return (<>
    <Panel title={`Lỗi phát hiện (${a.issues.length}) trên ${a.checked} trang đã xuất bản`}><Table head={['Mức', 'Trang', 'Vấn đề']} empty={!a.issues.length}>{a.issues.map((i, n) => <tr key={n}><td>{i.level}</td><td>{i.path}</td><td>{i.message}</td></tr>)}</Table></Panel>
    <Panel title="Gợi ý liên kết nội bộ"><Table head={['Từ trang', 'Liên kết đến', 'Chữ neo']} empty={!a.suggestions.length}>{a.suggestions.map((s) => <tr key={s.from + s.to}><td>{s.from}</td><td>{s.to}</td><td>{s.anchor}</td></tr>)}</Table></Panel>
    <Panel title="Lập chỉ mục"><p>Sơ đồ trang: <a className="underline" href="/sitemap.xml">/sitemap.xml</a> · <a className="underline" href="/robots.txt">/robots.txt</a>. Trạng thái lập chỉ mục của Google: <strong>chưa kết nối</strong> (cần tên miền công khai và Search Console).</p></Panel>
  </>);
}
function Import() {
  const form = (action: typeof keywordImportAction, title: string, help: string) => (
    <Panel title={title}><p className="mb-3 text-sm text-muted">{help}</p>
      <ActionForm action={action} className="flex flex-wrap items-end gap-2"><input type="file" name="file" accept=".csv,text/csv" aria-label={title} className="input max-w-sm" />
        <button name="mode" value="dry" className="btn-sm min-h-11">Chạy thử</button><button name="mode" value="save" className="btn-primary">Nhập</button></ActionForm></Panel>
  );
  return (<>
    {form(keywordImportAction, 'Nhập từ khóa (CSV)', 'Cột: keyword hoặc “Từ khóa”; intent; group; target_url; priority. Từ trùng được gộp nguồn.')}
    {form(metricsImportAction, 'Nhập số liệu Google Search Console (CSV)', 'Cột: Date (yyyy-mm-dd), Page, Query, Clicks, Impressions, Position. Được ghi là DỮ LIỆU THẬT — chỉ nhập tệp xuất từ Search Console.')}
  </>);
}
async function Redirects() {
  const rows = await db.select().from(redirects).orderBy(desc(redirects.createdAt));
  return <Panel title="Chuyển hướng 301 (khi đổi đường dẫn)">
    <ActionForm action={redirectAction} className="mb-4 flex flex-wrap gap-2"><input name="from" aria-label="Từ đường dẫn" placeholder="/kien-thuc/cu" className="input max-w-xs" /><input name="to" aria-label="Đến đường dẫn" placeholder="/kien-thuc/moi" className="input max-w-xs" /><button className="btn-primary">Thêm</button></ActionForm>
    <Table head={['Từ', 'Đến']} empty={!rows.length}>{rows.map((r) => <tr key={r.id}><td>{r.fromPath}</td><td>{r.toPath}</td></tr>)}</Table></Panel>;
}
