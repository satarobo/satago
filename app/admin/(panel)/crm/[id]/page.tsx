import { inArray } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { leadAction, privacyFormAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, OriginBadge, Panel, Table, Title } from '@/components/admin';
import { CONTACT_ROLES, GRADE_BANDS, PIPELINE, REGIONS } from '@/config/business';
import { db } from '@/db/client';
import { users } from '@/db/schema';
import { AppError } from '@/lib/errors';
import { getLead } from '@/lib/leads';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { formatDateTime } from '@/lib/text';

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let lead;
  try { lead = await getLead(actor, id); } catch (e) {
    if (e instanceof AppError && e.status === 403) return <Denied />;
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const staff = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.role, ['sales', 'crm_manager']));
  const map = (m: Record<string, string>, v: string | null) => (v ? m[v] ?? v : '—');
  const info: [string, string][] = [['Vai trò', map(CONTACT_ROLES, lead.role)], ['Tổ chức', lead.organization ?? '—'], ['Điện thoại', lead.phone ?? '—'], ['Email', lead.email ?? '—'], ['Kênh ưa thích', lead.preferredChannel ?? '—'], ['Khu vực', map(REGIONS, lead.region)], ['Khối lớp', map(GRADE_BANDS, lead.gradeBand)], ['Số người', String(lead.groupSize ?? '—')], ['Thời gian', lead.desiredTime ?? '—'], ['Chương trình', lead.programSlug ?? '—'], ['Điểm đến', lead.destinationSlug ?? '—'], ['Chạm đầu', lead.firstTouch ? `${lead.firstTouch.channel} ${lead.firstTouch.landing ?? ''}` : '—'], ['Chạm cuối', lead.lastTouch ? `${lead.lastTouch.channel} ${lead.lastTouch.landing ?? ''}` : '—']];
  return (
    <>
      <Title>{lead.ref} · {lead.name}</Title>
      <p className="mb-4 flex gap-2"><span className="badge">{(PIPELINE as Record<string, string>)[lead.status]}</span><OriginBadge origin={lead.origin} /></p>
      <div className="grid gap-x-6 xl:grid-cols-2">
        <Panel title="Thông tin"><dl className="text-sm">{info.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line py-1"><dt className="text-muted">{k}</dt><dd className="text-right break-all">{v}</dd></div>)}</dl><p className="mt-3 whitespace-pre-wrap">{lead.need}</p></Panel>
        <div>
          {can(actor, 'crm.update') && <Panel title="Cập nhật">
            <ActionForm action={leadAction} className="grid gap-2"><input type="hidden" name="id" value={lead.id} />
              <label>Trạng thái<select name="status" className="input" defaultValue={lead.status}>{Object.entries(PIPELINE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label>Lý do (bắt buộc khi không thành công/không hợp lệ)<input name="reason" className="input" defaultValue={lead.lostReason ?? ''} /></label>
              <label>Ghi chú<textarea name="note" className="input" /></label>
              <button className="btn-primary">Lưu</button></ActionForm>
          </Panel>}
          {can(actor, 'crm.assign') && <Panel title="Phân công">
            <ActionForm action={leadAction} className="flex gap-2"><input type="hidden" name="id" value={lead.id} />
              <select name="assigneeId" aria-label="Tư vấn viên" className="input" defaultValue={lead.assigneeId ?? ''}><option value="">Chưa phân công</option>{staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select><button className="btn-sm min-h-11">Giao</button></ActionForm>
          </Panel>}
          {can(actor, 'privacy.manage') && <Panel title="Yêu cầu quyền riêng tư">
            <a className="btn-sm mb-3 min-h-11" href={`/admin/export/lead?id=${lead.id}`}>Xuất dữ liệu của khách (JSON)</a>
            <ActionForm action={privacyFormAction} className="mb-4 grid gap-2"><input type="hidden" name="id" value={lead.id} /><input type="hidden" name="type" value="correct" />
              <input name="name" aria-label="Họ tên mới" placeholder="Họ tên mới" className="input" /><input name="organization" aria-label="Tổ chức mới" placeholder="Tổ chức mới" className="input" />
              <input name="email" aria-label="Email mới" placeholder="Email mới" className="input" /><input name="phone" aria-label="Số điện thoại mới" placeholder="Số điện thoại mới" className="input" />
              <button className="btn-sm min-h-11">Chỉnh sửa theo yêu cầu</button></ActionForm>
            <ActionForm action={privacyFormAction} className="grid gap-2"><input type="hidden" name="id" value={lead.id} />
              <select name="type" aria-label="Loại yêu cầu" className="input"><option value="withdraw_marketing">Rút đồng ý tiếp thị</option><option value="delete">Xoá dữ liệu cá nhân</option></select>
              <label className="flex gap-2 text-sm"><input type="checkbox" name="confirm" /> Tôi xác nhận xoá (không hoàn tác được)</label>
              <button className="btn-sm min-h-11">Thực hiện</button></ActionForm>
          </Panel>}
        </div>
      </div>
      <Panel title="Đồng ý"><Table head={['Loại', 'Đồng ý', 'Phiên bản chính sách', 'Lúc']}>{lead.consents.map((c) => <tr key={c.id}><td>{c.kind === 'service' ? 'Liên hệ tư vấn' : 'Tiếp thị'}</td><td>{c.granted ? 'Có' : 'Không'}</td><td>{c.policyVersion}</td><td>{formatDateTime(c.createdAt)}</td></tr>)}</Table></Panel>
      <Panel title="Hoạt động"><Table head={['Lúc', 'Loại', 'Nội dung']} empty={!lead.activities.length}>{lead.activities.map((a) => <tr key={a.id}><td>{formatDateTime(a.createdAt)}</td><td>{a.type}</td><td>{a.note}</td></tr>)}</Table></Panel>
    </>
  );
}
