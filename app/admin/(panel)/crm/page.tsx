import Link from 'next/link';
import { Denied, OriginBadge, Table, Title } from '@/components/admin';
import { flat, type SearchParams } from '@/components/filters';
import { CONTACT_ROLES, PIPELINE } from '@/config/business';
import { listLeads } from '@/lib/leads';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { formatDateTime } from '@/lib/text';

export default async function Crm({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireActor();
  if (!can(actor, 'crm.read_all') && !can(actor, 'crm.read_assigned')) return <Denied />;
  const p = await flat(searchParams);
  const rows = await listLeads(actor, { status: p.status && p.status in PIPELINE ? p.status : undefined });
  return (
    <>
      <Title actions={can(actor, 'crm.export') && <a className="btn-sm min-h-11" href="/admin/export/leads">Xuất CSV (được ghi nhật ký)</a>}>CRM Center</Title>
      <nav aria-label="Trạng thái" className="mb-4 flex flex-wrap gap-2"><Link href="/admin/crm" className="btn-sm min-h-11">Tất cả</Link>{Object.entries(PIPELINE).map(([k, l]) => <Link key={k} href={`/admin/crm?status=${k}`} aria-current={p.status === k ? 'page' : undefined} className="btn-sm min-h-11 aria-[current=page]:bg-primary aria-[current=page]:text-white">{l}</Link>)}</nav>
      <div className="card">
        <p className="mb-2 text-sm">{rows.length} khách{can(actor, 'crm.read_all') ? '' : ' được giao cho bạn'}. Liên hệ được che; mở hồ sơ để xem (có ghi nhật ký).</p>
        <Table head={['Mã', 'Khách', 'Vai trò', 'Liên hệ', 'Trạng thái', 'Nguồn', 'Lúc']} empty={!rows.length}>
          {rows.map((l) => <tr key={l.id}><td><Link className="font-medium underline" href={`/admin/crm/${l.id}`}>{l.ref}</Link></td><td>{l.name}<br /><span className="text-muted">{l.organization}</span></td><td>{(CONTACT_ROLES as Record<string, string>)[l.role]}</td><td>{l.contact}</td><td>{(PIPELINE as Record<string, string>)[l.status]}</td><td><OriginBadge origin={l.origin} /></td><td>{formatDateTime(l.createdAt)}</td></tr>)}
        </Table>
      </div>
    </>
  );
}
