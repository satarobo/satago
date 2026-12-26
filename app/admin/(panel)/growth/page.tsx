import Link from 'next/link';
import { growthAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, Panel, Table, Title } from '@/components/admin';
import { currentLessons } from '@/lib/growth/learn';
import { buildReport } from '@/lib/growth/report';
import { competitorList, latestSpy } from '@/lib/growth/spy';
import { todayPlan } from '@/lib/growth/writer';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { getSetting } from '@/lib/settings';
import { pairedChat } from '@/lib/telegram/bot';

export const dynamic = 'force-dynamic';

function Act({ op, label, id, primary }: { op: string; label: string; id?: string; primary?: boolean }) {
  return <ActionForm action={growthAction} className="inline-block"><input type="hidden" name="op" value={op} />{id && <input type="hidden" name="id" value={id} />}<button className={primary ? 'btn-primary' : 'btn-sm min-h-11'}>{label}</button></ActionForm>;
}

export default async function Growth() {
  const actor = await requireActor();
  if (!can(actor, 'seo.read')) return <Denied />;
  const manage = can(actor, 'entry.publish');
  const [plan, report, rivals, spy, lessons, paused, auto, beat, chat] = await Promise.all([
    todayPlan(), buildReport(), competitorList(), latestSpy(), currentLessons(), getSetting('growth_paused', false), getSetting('autopilot', false), getSetting<number>('worker_heartbeat', 0), pairedChat(),
  ]);
  const alive = Date.now() - beat < (process.env.VERCEL ? 35 * 60_000 : 60_000);
  return (
    <>
      <Title>Agent tăng trưởng</Title>
      <Panel title="Điều khiển">
        <p>Tiến trình nền: <strong>{alive ? 'đang chạy' : 'KHÔNG chạy'}</strong> · Agent: <strong>{paused ? 'đang dừng' : 'bật'}</strong> · Tự đăng: <strong>{auto ? 'bật' : 'tắt'}</strong> · Telegram: <strong>{chat ? 'đã ghép' : 'chưa ghép'}</strong></p>
        {manage && <div className="mt-3 flex flex-wrap gap-2">
          <Act op={paused ? 'resume' : 'pause'} label={paused ? 'Chạy lại' : 'Dừng agent'} primary />
          <Act op={auto ? 'auto-off' : 'auto-on'} label={auto ? 'Tắt tự đăng' : 'Bật tự đăng'} />
        </div>}
      </Panel>
      <Panel title="Bài hôm nay">
        <Table head={['Giờ', 'Bài', 'Điểm', 'Trạng thái', 'Nhận xét', '']} empty={!plan.length}>
          {plan.map((p) => <tr key={p.id}><td>{p.slot}</td><td>{p.entryId ? <Link className="underline" href={`/admin/content/${p.entryId}`}>{p.title}</Link> : p.keyword}</td><td>{p.score ?? '–'}</td><td><span className="badge">{p.status}</span></td>
            <td className="text-sm text-muted">{p.notes.slice(0, 2).join(' · ')}</td><td>{manage && p.status === 'review' && <span className="flex gap-1"><Act op="approve" id={p.id} label="Duyệt" /><Act op="reject" id={p.id} label="Bỏ" /></span>}</td></tr>)}
        </Table>
      </Panel>
      <Panel title="Đối thủ">
        {manage && <ActionForm action={growthAction} className="mb-3 flex flex-wrap items-end gap-2"><input type="hidden" name="op" value="competitor" /><label>Tên miền<input name="domain" required className="input" placeholder="tenmien.vn" /></label><button className="btn-sm min-h-11">Thêm</button></ActionForm>}
        <Table head={['Tên miền', 'Số trang', 'Nguồn']} empty={!rivals.length}>{rivals.map((c) => <tr key={c.id}><td>{c.domain}</td><td>{c.pages}</td><td>{c.addedBy}</td></tr>)}</Table>
        <ul className="mt-3 list-disc pl-5">{spy.suggestions.map((s) => <li key={s.text}><strong>{s.kind}:</strong> {s.text} {s.url && <a className="underline" href={s.url} rel="nofollow noreferrer" target="_blank">xem</a>}</li>)}</ul>
      </Panel>
      <Panel title={`Bài học tự rút (bản ${lessons.version})`}>
        <ul className="list-disc pl-5">{[...lessons.lessons, ...lessons.criteria].map((l) => <li key={l}>{l}</li>)}</ul>
        {manage && lessons.version > 0 && <div className="mt-3"><Act op="rollback" label="Quay lại bản trước" /></div>}
      </Panel>
      <Panel title="Báo cáo hôm nay"><pre className="whitespace-pre-wrap text-sm">{report}</pre></Panel>
    </>
  );
}
