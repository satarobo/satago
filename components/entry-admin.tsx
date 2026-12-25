import { eq, inArray, sql } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createEntryAction, saveEntryAction, workflowAction } from '@/app/admin/actions';
import { KINDS, kindSpec, STATUS_LABELS, type Field, type Kind } from '@/config/fields';
import { db } from '@/db/client';
import { entries, revisions, users } from '@/db/schema';
import { guardContent } from '@/lib/content-guard';
import { getForEdit } from '@/lib/entries';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { formatDateTime, normalize } from '@/lib/text';
import { ActionForm } from './action-form';
import { Denied, OriginBadge, Panel, Table, Title } from './admin';
import { flat, type SearchParams } from './filters';

type Area = 'catalog' | 'content';
const kindsOf = (area: Area) => (Object.keys(KINDS) as Kind[]).filter((k) => KINDS[k].area === area);

export async function EntryList({ area, searchParams }: { area: Area; searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!can(actor, `${area}.read`)) return <Denied />;
  const p = await flat(searchParams);
  const kinds = kindsOf(area);
  const kind = kinds.find((k) => k === p.kind) ?? kinds[0];
  const rows = await db.select({ id: entries.id, slug: entries.slug, origin: entries.origin, archived: entries.archived, updatedAt: entries.updatedAt, live: entries.publishedRevisionId, status: revisions.status, version: revisions.version, data: revisions.data })
    .from(entries).innerJoin(revisions, eq(revisions.id, entries.latestRevisionId)).where(eq(entries.kind, kind)).orderBy(sql`${entries.updatedAt} desc`);
  const shown = rows.filter((r) => (!p.status || r.status === p.status) && (!p.q || normalize(`${r.data.title} ${r.slug}`).includes(normalize(p.q))));
  return (
    <>
      <Title actions={can(actor, `${area}.edit`) && <Link className="btn-primary" href={`/admin/${area}/new?kind=${kind}`}>Thêm {KINDS[kind].label.toLowerCase()}</Link>}>{area === 'catalog' ? 'Quản lý sản phẩm' : 'Quản lý nội dung'}</Title>
      <nav aria-label="Loại" className="mb-4 flex flex-wrap gap-2">{kinds.map((k) => <Link key={k} href={`/admin/${area}?kind=${k}`} aria-current={k === kind ? 'page' : undefined} className="btn-sm min-h-11 aria-[current=page]:bg-primary aria-[current=page]:text-white">{KINDS[k].label}</Link>)}</nav>
      <form className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="kind" value={kind} />
        <input name="q" aria-label="Tìm" placeholder="Tìm theo tên" className="input max-w-xs" defaultValue={p.q} />
        <select name="status" aria-label="Trạng thái" className="input w-auto" defaultValue={p.status ?? ''}><option value="">Mọi trạng thái</option>{Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className="btn-sm min-h-11">Lọc</button>
      </form>
      <div className="card">
        <Table head={['Tiêu đề', 'Bản mới nhất', 'Công khai', 'Nguồn', 'Cập nhật']} empty={!shown.length}>
          {shown.map((r) => <tr key={r.id}><td><Link className="font-medium underline" href={`/admin/${area}/${r.id}`}>{r.data.title || r.slug}</Link><br /><span className="text-muted">{r.slug}</span></td><td>v{r.version} · {STATUS_LABELS[r.status] ?? r.status}</td><td>{r.archived ? 'Lưu trữ' : r.live ? 'Có' : 'Chưa'}</td><td><OriginBadge origin={r.origin} /></td><td>{formatDateTime(r.updatedAt)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}

/** Gợi ý slug có sẵn cho trường tham chiếu (danh mục, cụm chủ đề). */
async function slugOptions() {
  const rows = await db.select({ kind: entries.kind, slug: entries.slug }).from(entries).where(inArray(entries.kind, ['category', 'topic']));
  return Object.fromEntries(['category', 'topic'].map((k) => [k, rows.filter((r) => r.kind === k).map((r) => r.slug)]));
}

function Input({ field, value, suggest }: { field: Field; value: any; suggest?: string[] }) {
  const id = `e-${field.name}`;
  const common = { id, name: field.name, className: 'input' };
  const help = field.type === 'pairs' ? `Mỗi dòng: ${field.pair![0]} | ${field.pair![1]}` : field.help;
  if (field.type === 'bool') return <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name={field.name} defaultChecked={!!value} className="size-5" /> {field.label}</label>;
  if (field.type === 'multi') return <fieldset><legend className="label">{field.label}</legend><div className="flex flex-wrap gap-3">{Object.entries(field.options!).map(([v, l]) => <label key={v} className="flex min-h-9 items-center gap-1"><input type="checkbox" name={field.name} value={v} defaultChecked={value?.includes(v)} /> {l}</label>)}</div></fieldset>;
  return (
    <div>
      <label className="label" htmlFor={id}>{field.label}{field.required ? ' *' : ''}</label>
      {field.type === 'select' ? <select {...common} defaultValue={value ?? ''}><option value="">— Chọn —</option>{Object.entries(field.options!).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : field.type === 'markdown' ? <textarea {...common} rows={14} defaultValue={value ?? ''} />
          : ['textarea', 'lines', 'pairs'].includes(field.type) ? <textarea {...common} rows={4} defaultValue={field.type === 'lines' ? (value ?? []).join('\n') : field.type === 'pairs' ? (value ?? []).map((x: string[]) => x.join(' | ')).join('\n') : value ?? ''} />
            : <input {...common} list={suggest ? `${id}-list` : undefined} inputMode={field.type === 'number' ? 'numeric' : undefined} defaultValue={value ?? ''} />}
      {suggest && <datalist id={`${id}-list`}>{suggest.map((s) => <option key={s} value={s} />)}</datalist>}
      {help && <p className="mt-1 text-xs text-muted">{help}</p>}
    </div>
  );
}

export async function NewEntry({ area, searchParams }: { area: Area; searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!can(actor, `${area}.edit`)) return <Denied />;
  const p = await flat(searchParams);
  const kind = kindsOf(area).find((k) => k === p.kind) ?? kindsOf(area)[0];
  return (
    <>
      <Title>Thêm {KINDS[kind].label.toLowerCase()}</Title>
      <ActionForm action={createEntryAction} className="card grid gap-4">
        <input type="hidden" name="kind" value={kind} />
        <label><span className="label">Đường dẫn (để trống sẽ tạo từ tiêu đề)</span><input name="slug" className="input" /></label>
        {await slugOptions().then((o) => KINDS[kind].fields.map((f) => <Input key={f.name} field={f} value={undefined} suggest={o[f.name]} />))}
        <div><button className="btn-primary">Tạo bản nháp</button></div>
      </ActionForm>
    </>
  );
}

export async function EditEntry({ area, id }: { area: Area; id: string }) {
  const actor = await requireActor();
  if (!can(actor, `${area}.read`)) return <Denied />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { entry, latest, history, published } = await getForEdit(actor, id).catch(() => notFound());
  const spec = kindSpec(entry.kind);
  if (spec.area !== area) notFound();
  const editable = can(actor, `${area}.edit`);
  const options = await slugOptions();
  const issues = guardContent(entry.kind, latest.data);
  const next = spec.steps[spec.steps.indexOf(latest.status === 'hold' ? 'draft' : latest.status) + 1];
  const people = new Map((await db.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.id, u.name]));
  const button = (action: string, label: string, primary = false) => <button key={action} name="action" value={action} className={primary ? 'btn-primary' : 'btn-sm min-h-11'}>{label}</button>;
  return (
    <>
      <Title actions={<div className="flex gap-2"><Link className="btn-sm min-h-11" href={`/admin/preview/${latest.id}`}>Xem trước</Link>{published && !entry.archived && <Link className="btn-sm min-h-11" href={spec.path(entry.slug)}>Xem trang công khai</Link>}</div>}>{latest.data.title || entry.slug}</Title>
      <p className="mb-4 flex flex-wrap gap-2"><span className="badge">{spec.label}</span><span className="badge">Phiên bản {latest.version}: {STATUS_LABELS[latest.status]}</span><span className="badge">{published ? `Đang công khai: v${published.version}` : 'Chưa công khai'}</span><OriginBadge origin={entry.origin} /></p>
      {issues.length > 0 && <div className="card mb-4 border-danger"><p className="font-semibold">Cần xử lý trước khi duyệt</p><ul className="list-disc pl-5 text-sm">{issues.map((i) => <li key={i.message} className={i.hard ? 'text-danger' : ''}>{i.message}</li>)}</ul></div>}
      <Panel title="Quy trình duyệt">
        <p className="mb-3 text-sm text-muted">{spec.steps.map((s) => STATUS_LABELS[s]).join(' → ')}</p>
        <ActionForm key={latest.id} action={workflowAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={entry.id} /><input type="hidden" name="revisionId" value={latest.id} />
          {next && next !== 'published' && !['approved', 'scheduled', 'published'].includes(latest.status) && button('advance', `Chuyển sang “${STATUS_LABELS[next]}”`, true)}
          {can(actor, 'entry.review') && !['draft', 'published'].includes(latest.status) && button('back', 'Trả về nháp')}
          {!['hold', 'published'].includes(latest.status) && button('hold', 'Tạm giữ')}
          {can(actor, 'entry.publish') && ['approved', 'scheduled'].includes(latest.status) && <>
            {button('publish', 'Xuất bản ngay', true)}
            <label className="text-sm">Hẹn giờ (giờ Việt Nam)<input type="datetime-local" name="scheduledAt" className="input" /></label>{button('schedule', 'Hẹn giờ')}</>}
          {can(actor, 'entry.publish') && published && button('unpublish', 'Gỡ khỏi công khai')}
          {can(actor, 'entry.publish') && button(entry.archived ? 'restore' : 'archive', entry.archived ? 'Bỏ lưu trữ' : 'Lưu trữ')}
        </ActionForm>
      </Panel>
      <ActionForm action={saveEntryAction} className="card mb-6">
        <div key={latest.id} className="grid gap-4">
          <input type="hidden" name="id" value={entry.id} /><input type="hidden" name="kind" value={entry.kind} /><input type="hidden" name="version" value={latest.version} />
          <fieldset disabled={!editable} className="grid gap-4">{spec.fields.map((f) => <Input key={f.name} field={f} value={latest.data[f.name]} suggest={options[f.name]} />)}</fieldset>
        </div>
        {editable && <button className="btn-primary mt-4">Lưu phiên bản mới</button>}
      </ActionForm>
      <Panel title="Lịch sử phiên bản">
        <Table head={['Phiên bản', 'Trạng thái', 'Người soạn', 'Người duyệt', 'Lúc', 'Ghi chú']}>{history.map((r) => <tr key={r.id}><td><Link className="underline" href={`/admin/preview/${r.id}`}>v{r.version}</Link></td><td>{STATUS_LABELS[r.status]}</td><td>{people.get(r.authorId!) ?? 'Hệ thống'}</td><td>{people.get(r.approvedBy!) ?? '—'}</td><td>{formatDateTime(r.createdAt)}</td><td>{r.note}</td></tr>)}</Table>
      </Panel>
    </>
  );
}
