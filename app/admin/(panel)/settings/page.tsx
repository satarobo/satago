import { settingsAction } from '@/app/admin/actions';
import { ActionForm } from '@/components/action-form';
import { Denied, Panel, Title } from '@/components/admin';
import { ROLES } from '@/config/business';
import { db } from '@/db/client';
import { users } from '@/db/schema';
import { liveKeyPresent, providerMode } from '@/lib/ai/provider';
import { can } from '@/lib/rbac';
import { requireActor } from '@/lib/session';
import { showSample, siteUrl } from '@/lib/settings';

export default async function Settings() {
  const actor = await requireActor();
  if (!can(actor, 'settings.manage')) return <Denied />;
  const list = await db.select().from(users).orderBy(users.email);
  const mode = await providerMode();
  return (
    <>
      <Title>Cài đặt</Title>
      <Panel title="Nhà cung cấp AI">
        <ActionForm action={settingsAction} className="flex flex-wrap items-end gap-2"><input type="hidden" name="op" value="provider" />
          <label><span className="label">Chế độ</span><select name="mode" className="input" defaultValue={mode}><option value="none">Không có</option><option value="test">Kiểm thử (không gọi AI)</option><option value="cli">Claude Code trên máy (dùng gói đăng nhập)</option><option value="live">Thật (Claude API, tính phí)</option></select></label><button className="btn-primary">Lưu</button></ActionForm>
        <p className="mt-2 text-sm">Khoá API: {liveKeyPresent() ? 'đã cấu hình' : 'chưa có — đặt trong .data/providers.json (mẫu: config/providers.example.json)'}. Mô hình mặc định yêu cầu lưu dữ liệu 30 ngày phía Anthropic.</p>
      </Panel>
      <Panel title="Trạng thái kết nối">
        <ul className="list-disc pl-5 text-sm"><li>Địa chỉ site: {siteUrl()}</li><li>Dữ liệu mẫu: {showSample() ? 'đang hiển thị (đặt SHOW_SAMPLE_DATA=false để ẩn)' : 'đã ẩn'}</li><li>Google Search Console API: chưa kết nối (nhập CSV ở SEO Center)</li><li>Google Analytics 4: chưa kết nối</li><li>Google Trends: chưa kết nối</li><li>Gửi email / Zalo: chưa kết nối</li></ul>
      </Panel>
      <Panel title="Tài khoản">
        {list.map((u) => <ActionForm key={u.id} action={settingsAction} className="flex flex-wrap items-center gap-2 border-b border-line py-2 text-sm">
          <input type="hidden" name="op" value="user" /><input type="hidden" name="id" value={u.id} /><span className="w-56 break-all">{u.email}</span>
          <select name="role" aria-label={`Vai trò ${u.email}`} className="input w-auto" defaultValue={u.role}>{Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label className="flex gap-1"><input type="checkbox" name="active" defaultChecked={u.active} /> Hoạt động</label><button className="btn-sm">Lưu</button></ActionForm>)}
      </Panel>
    </>
  );
}
