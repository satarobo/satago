import { desc, eq } from 'drizzle-orm';
import { agentAction, proposalAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, OriginBadge, Panel, Table, Tabs, Title } from '@/components/admin';
import { flat, type SearchParams } from '@/components/filters';
import { db } from '@/db/client';
import { agentConfigs, agentRuns, auditLogs, entries, jobs, promptVersions, proposals } from '@/db/schema';
import { AGENTS, BASE_PROMPT } from '@/lib/ai/agents';
import { liveKeyPresent, providerMode } from '@/lib/ai/provider';
import { monthSpend, qaScore } from '@/lib/ai/runner';
import { can, type Actor } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { getSetting } from '@/lib/settings';
import { formatDateTime } from '@/lib/text';

const TABS = { agents: 'Agent', tasks: 'Hàng đợi', review: 'Chờ duyệt', cost: 'Chi phí & nhật ký', improve: 'Tự nâng cấp' };
const MODES = { none: 'Không có (mọi tác vụ bị chặn)', test: 'Kiểm thử (tất định, không gọi AI, chi phí 0)', live: 'Thật (gọi Claude, tính phí)', cli: 'Claude Code trên máy' };
const btn = (action: typeof agentAction, op: string, id: string, label: string, primary = false) => (
  <ActionForm action={action} className="inline-block"><input type="hidden" name="op" value={op} /><input type="hidden" name="id" value={id} /><button className={primary ? 'btn-primary mr-2' : 'btn-sm mr-1'}>{label}</button></ActionForm>
);

export default async function Agents({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!can(actor, 'agent.read')) return <Denied />;
  const p = await flat(searchParams);
  const tab = p.tab && p.tab in TABS ? p.tab : 'agents';
  const [mode, paused] = [await providerMode(), await getSetting('agents_paused', false)];
  return (
    <>
      <Title actions={can(actor, 'agent.operate') && btn(agentAction, paused ? 'resume' : 'pause', 'all', paused ? 'Chạy lại toàn bộ' : 'Tạm dừng toàn bộ')}>AI Agent Center</Title>
      <p className="mb-4 rounded-lg bg-white p-3">Nhà cung cấp AI: <strong>{MODES[mode]}</strong>{mode === 'live' && !liveKeyPresent() && <span className="text-danger"> — chưa có khoá API</span>}{paused ? <span className="text-danger"> · ĐANG TẠM DỪNG</span> : ''}. Đổi chế độ ở mục Cài đặt.</p>
      <Tabs base="/admin/agents" tabs={TABS} current={tab} />
      {tab === 'agents' && <AgentList actor={actor} />}
      {tab === 'tasks' && <Tasks />}
      {tab === 'review' && <Review />}
      {tab === 'cost' && <Cost showLog={can(actor, 'agent.admin')} />}
      {tab === 'improve' && <Improve actor={actor} />}
    </>
  );
}

async function AgentList({ actor }: { actor: Actor }) {
  const configs = await db.select().from(agentConfigs).orderBy(agentConfigs.code);
  const prompts = new Map((await db.select().from(promptVersions)).map((v) => [v.id, v]));
  const articles = await db.select({ slug: entries.slug }).from(entries).where(eq(entries.kind, 'article'));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {await Promise.all(configs.map(async (c) => {
        const def = AGENTS.find((a) => a.code === c.code)!;
        const prompt = prompts.get(c.activePromptId!)!;
        return (
          <section key={c.code} className="card" data-testid={`agent-${c.code}`}>
            <h2 className="h3">{c.code} · {c.name} {!c.enabled && <span className="badge">Tắt</span>}</h2>
            <p className="mt-1 text-sm">{def.task}</p>
            <p className="mt-2 text-xs text-muted">Quyền: {def.permissions.join('; ')}.<br />Nghiệm thu: {def.acceptance}<br />Lịch: {c.scheduleEnabled ? `mỗi ${c.everyHours} giờ` : 'tắt'} · Ngân sách: {c.monthlyBudgetUsd} USD/tháng (đã dùng {(await monthSpend(c.code)).toFixed(4)}) · Mô hình: {c.model} · Lời nhắc v{prompt.version} ({prompt.hash.slice(0, 8)})</p>
            <details className="mt-2"><summary className="min-h-9 cursor-pointer underline">Lời nhắc và cấu trúc đầu ra</summary><p className="mt-1 whitespace-pre-wrap text-xs">{BASE_PROMPT}{'\n\n'}{prompt.prompt}</p><p className="mt-1 text-xs">Đầu ra: {Object.keys((def.output.shape.output as any).shape).join(', ')} + sources, assumptions, risk_flags, confidence.</p></details>
            {can(actor, 'agent.operate') && <details className="mt-2"><summary className="min-h-9 cursor-pointer font-medium underline">Giao việc</summary>
              <ActionForm action={agentAction} className="mt-2 grid gap-2"><input type="hidden" name="op" value="run" /><input type="hidden" name="id" value={c.code} />
                <input name="topic" aria-label="Chủ đề" placeholder="Chủ đề" className="input" />
                {def.needsArticle ? <select name="articleSlug" aria-label="Bài viết" className="input">{articles.map((a) => <option key={a.slug}>{a.slug}</option>)}</select> : <textarea name="notes" aria-label="Ghi chú" placeholder="Ghi chú (ví dụ quan sát SERP)" className="input" />}
                <button className="btn-primary">Đưa vào hàng đợi</button></ActionForm></details>}
            {can(actor, 'agent.admin') && <details className="mt-2"><summary className="min-h-9 cursor-pointer underline">Cấu hình</summary>
              <ActionForm action={agentAction} className="mt-2 grid gap-2 text-sm"><input type="hidden" name="op" value="config" /><input type="hidden" name="id" value={c.code} />
                <label className="flex gap-2"><input type="checkbox" name="enabled" defaultChecked={c.enabled} /> Bật agent</label>
                <label className="flex gap-2"><input type="checkbox" name="scheduleEnabled" defaultChecked={c.scheduleEnabled} /> Chạy theo lịch</label>
                <label>Chu kỳ (giờ)<input name="everyHours" type="number" min="1" defaultValue={c.everyHours} className="input" /></label>
                <label>Trần ngân sách tháng (USD)<input name="budget" type="number" min="0" step="0.5" defaultValue={c.monthlyBudgetUsd} className="input" /></label>
                <button className="btn-sm">Lưu</button></ActionForm></details>}
          </section>
        );
      }))}
    </div>
  );
}
async function Tasks() {
  const rows = await db.select().from(jobs).orderBy(desc(jobs.createdAt)).limit(60);
  return <Panel title="Hàng đợi (tiến trình nền: npm run worker)">
    <Table head={['Việc', 'Trạng thái', 'Lần thử', 'Ghi chú', 'Tạo lúc', '']} empty={!rows.length}>{rows.map((j) => <tr key={j.id}><td>{j.agentCode ?? j.type}<br /><span className="text-muted">{j.payload.topic}</span></td><td>{j.status}</td><td>{j.attempts}/{j.maxAttempts}</td><td>{j.error}</td><td>{formatDateTime(j.createdAt)}</td>
      <td>{['hold', 'blocked', 'cancelled', 'failed'].includes(j.status) && btn(agentAction, 'retry', j.id, 'Chạy lại')}{['queued', 'hold', 'blocked'].includes(j.status) && btn(agentAction, 'cancel', j.id, 'Huỷ')}</td></tr>)}</Table></Panel>;
}
async function Review() {
  const runs = await db.select().from(agentRuns).orderBy(desc(agentRuns.createdAt)).limit(30);
  return <>{!runs.length && <p className="card text-muted">Chưa có lượt chạy.</p>}{runs.map((r) => {
    const out = r.output as any;
    const qa = r.agentCode === 'A08' && out ? qaScore(out.output) : null;
    return (
      <section key={r.id} className="card mb-4">
        <h2 className="h3">{r.agentCode} · {formatDateTime(r.createdAt)} <OriginBadge origin={r.origin} /></h2>
        <p className="text-sm">{r.status === 'failed' ? <span className="text-danger">Lỗi: {r.error}</span> : `Trạng thái duyệt: ${r.reviewStatus}`} {qa && `· Điểm QA ${qa.total}/100 — ${qa.pass ? 'đạt' : 'chưa đạt'}`}</p>
        {out && <details className="mt-2"><summary className="min-h-9 cursor-pointer underline">Xem kết quả</summary><pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-soft p-3 text-xs">{JSON.stringify(out, null, 2)}</pre></details>}
        {r.status === 'succeeded' && r.reviewStatus === 'pending' && <div className="mt-2">{btn(agentAction, 'accept', r.id, 'Chấp nhận', true)}{btn(agentAction, 'refuse', r.id, 'Từ chối')}</div>}
      </section>
    );
  })}</>;
}
async function Cost({ showLog }: { showLog: boolean }) {
  const runs = await db.select().from(agentRuns).orderBy(desc(agentRuns.createdAt)).limit(100);
  const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(40);
  return (<>
    <Panel title="Chi phí theo lượt chạy"><Table head={['Lúc', 'Agent', 'Chế độ', 'Token vào/ra', 'USD', 'ms', 'Kết quả']} empty={!runs.length}>{runs.map((r) => <tr key={r.id}><td>{formatDateTime(r.createdAt)}</td><td>{r.agentCode}</td><td>{r.provider}</td><td>{r.inputTokens}/{r.outputTokens}</td><td>{r.costUsd.toFixed(4)}</td><td>{r.durationMs}</td><td>{r.status}</td></tr>)}</Table></Panel>
    {showLog && <Panel title="Nhật ký thao tác"><Table head={['Lúc', 'Ai', 'Hành động', 'Đối tượng']}>{logs.map((l) => <tr key={l.id}><td>{formatDateTime(l.createdAt)}</td><td>{l.actor}</td><td>{l.action}</td><td className="break-all">{l.target}</td></tr>)}</Table></Panel>}
  </>);
}
async function Improve({ actor }: { actor: Actor }) {
  const rows = await db.select().from(proposals).orderBy(desc(proposals.createdAt)).limit(30);
  const owner = can(actor, 'improve.approve');
  return (<>
    <Panel title="AI tự nâng cấp có kiểm soát">
      <p className="mb-3 text-sm">Đề xuất → kiểm thử trên nhánh riêng → chủ quản trị duyệt → gộp → có thể hoàn tác. Không tự triển khai. Bản vá không được đụng đăng nhập, phân quyền, mã hoá, cơ sở dữ liệu, cấu hình bảo mật hay kiểm thử.</p>
      <p className="mb-3 rounded-lg bg-accent p-3 text-sm font-semibold">Kiểm thử bản vá chạy mã lạ trong hộp cát macOS (không mạng, không đọc thư mục người dùng). Hộp cát không phải máy ảo, và mã đã gộp sẽ chạy không giới hạn: đọc kỹ diff trước khi bấm.</p>
      {can(actor, 'agent.operate') && btn(proposalAction, 'scan', 'all', 'Quét kết quả bị từ chối để đề xuất lời nhắc')}
      {can(actor, 'agent.operate') && <details className="mt-3"><summary className="min-h-9 cursor-pointer underline">Tạo đề xuất thủ công</summary>
        <ActionForm action={proposalAction} className="mt-2 grid gap-2"><input type="hidden" name="op" value="create" />
          <label>Loại<select name="kind" className="input"><option value="prompt">Lời nhắc</option><option value="code">Bản vá mã (git diff)</option><option value="feature">Tính năng mới</option><option value="bug">Lỗi phát hiện</option></select></label>
          <input name="title" aria-label="Tiêu đề đề xuất" placeholder="Tiêu đề" className="input" /><textarea name="rationale" aria-label="Lý do" placeholder="Lý do" className="input" />
          <label>Agent (cho lời nhắc)<select name="agentCode" className="input"><option value="">—</option>{AGENTS.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
          <textarea name="prompt" aria-label="Lời nhắc mới" placeholder="Lời nhắc mới" rows={4} className="input" /><textarea name="diff" aria-label="Git diff" placeholder="diff --git a/lib/... b/lib/..." rows={6} className="input font-mono text-xs" />
          <button className="btn-primary">Tạo</button></ActionForm></details>}
    </Panel>
    {rows.map((p) => (
      <section key={p.id} className="card mb-4">
        <h2 className="h3">{p.title} <span className="badge">{p.kind}</span> <span className="badge">{p.status}</span></h2>
        <p className="text-sm">{p.rationale}</p>
        {(p.payload.diff || p.payload.prompt) && <details><summary className="min-h-9 cursor-pointer underline">Xem thay đổi</summary><pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-soft p-3 text-xs">{p.payload.diff ?? p.payload.prompt}</pre></details>}
        {p.report && <details><summary className="min-h-9 cursor-pointer underline">Báo cáo kiểm thử</summary><pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-soft p-3 text-xs">{JSON.stringify(p.report, null, 2)}</pre></details>}
        {owner && <div className="mt-2">
          {['proposed', 'failed'].includes(p.status) && ['prompt', 'code'].includes(p.kind) && btn(proposalAction, 'test', p.id, 'Kiểm thử', true)}
          {(p.status === 'awaiting_approval' || (p.status === 'proposed' && ['feature', 'bug'].includes(p.kind))) && btn(proposalAction, 'approve', p.id, p.kind === 'code' ? 'Duyệt & gộp' : 'Duyệt', true)}
          {['proposed', 'awaiting_approval', 'failed'].includes(p.status) && btn(proposalAction, 'reject', p.id, 'Từ chối')}
          {p.status === 'merged' && btn(proposalAction, 'rollback', p.id, 'Hoàn tác')}
        </div>}
      </section>
    ))}
  </>);
}
