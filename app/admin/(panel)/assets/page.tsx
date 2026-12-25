import { assetAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, Panel, Title } from '@/components/admin';
import { listAssets } from '@/lib/assets';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';

export default async function Assets() {
  const actor = await requireActor();
  if (!can(actor, 'asset.edit')) return <Denied />;
  const rows = await listAssets();
  return (
    <>
      <Title>Thư viện ảnh</Title>
      <Panel title="Tải ảnh lên (PNG, JPEG, WebP ≤ 3 MB)">
        <ActionForm action={assetAction} className="grid gap-3 md:grid-cols-2">
          <label><span className="label">Tệp</span><input type="file" name="file" accept="image/png,image/jpeg,image/webp" className="input" /></label>
          <label><span className="label">Mô tả ảnh (alt) *</span><input name="alt" className="input" /></label>
          <label><span className="label">Quyền sử dụng *</span><select name="rightsStatus" className="input"><option value="">— Chọn —</option><option value="owned">SataGo sở hữu</option><option value="licensed">Có giấy phép</option></select></label>
          <label><span className="label">Ghi chú giấy phép / đồng ý của người trong ảnh</span><input name="licenseNote" className="input" /></label>
          <div><button className="btn-primary">Tải lên</button></div>
        </ActionForm>
      </Panel>
      <div className="grid-cards">{rows.map((a) => <figure key={a.id} className="card"><img src={`/api/media/${a.id}`} alt={a.alt} className="aspect-video w-full rounded-lg object-cover" /><figcaption className="mt-2 text-sm">{a.alt}<br /><code className="break-all text-xs">{a.id}</code><br /><span className="text-muted">{a.rightsStatus === 'owned' ? 'Sở hữu' : 'Giấy phép'} {a.licenseNote}</span></figcaption></figure>)}</div>
    </>
  );
}
