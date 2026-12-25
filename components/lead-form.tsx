'use client';
import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { CONTACT_ROLES, GRADE_BANDS, LEAD_LIMITS, REGIONS } from '@/config/business';
import { touches, track } from './tracker';

type Props = { role?: string; program?: string; destination?: string; grade?: string };

export function LeadForm({ role, program, destination, grade }: Props) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [done, setDone] = useState<{ ref: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ key: string; body: string } | null>(null);
  const started = useRef(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = JSON.stringify({ ...f, consent: f.consent === 'on', marketing: f.marketing === 'on', policyVersion: LEAD_LIMITS.policyVersion, program, destination, ...touches() });
    // Cùng nội dung gửi lại dùng cùng khoá; nội dung đổi thì sinh khoá mới.
    if (attempt.current?.body !== body) attempt.current = { key: crypto.randomUUID(), body };
    setBusy(true); setErrors({}); setMessage('');
    try {
      const res = await fetch('/api/v1/leads', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': attempt.current.key }, body });
      const json = await res.json();
      if (res.ok) { setDone({ ref: json.data.lead_ref, message: json.data.message }); return; }
      setErrors(json.error?.field_errors ?? {});
      setMessage(json.error?.message ?? 'Chưa gửi được. Vui lòng thử lại.');
      track('lead_submit_error', { code: String(res.status) });
      const first = Object.keys(json.error?.field_errors ?? {})[0];
      if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
    } catch {
      setMessage('Mất kết nối, yêu cầu chưa được gửi. Vui lòng thử lại.');
      track('lead_submit_error', { code: 'network' });
    } finally { setBusy(false); }
  }

  if (done) return (
    <div className="card bg-soft" role="status">
      <h2 className="h3">Đã nhận yêu cầu</h2>
      <p className="mt-2">{done.message}</p>
      <p className="mt-2">Mã tham chiếu: <strong data-testid="lead-ref">{done.ref}</strong></p>
      <Link href="/" className="btn-outline mt-4">Về trang chủ</Link>
    </div>
  );

  const field = (name: string, label: string, el: React.ReactNode) => (
    <div>
      <label className="label" htmlFor={`f-${name}`}>{label}</label>
      {el}
      {errors[name] && <p id={`e-${name}`} className="mt-1 text-sm text-danger">{errors[name]}</p>}
    </div>
  );
  const p = (name: string) => ({ id: `f-${name}`, name, className: 'input', 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `e-${name}` : undefined });
  const options = (map: Record<string, string>) => Object.entries(map).map(([v, l]) => <option key={v} value={v}>{l}</option>);

  return (
    <form onSubmit={submit} noValidate className="card grid gap-4 md:grid-cols-2" onFocus={() => { if (!started.current) { started.current = true; track('form_start'); } }}>
      {field('role', 'Bạn là *', <select {...p('role')} defaultValue={role && role in CONTACT_ROLES ? role : ''}><option value="">— Chọn —</option>{options(CONTACT_ROLES)}</select>)}
      {field('name', 'Họ và tên *', <input {...p('name')} autoComplete="name" />)}
      {field('phone', 'Số điện thoại', <input {...p('phone')} type="tel" autoComplete="tel" />)}
      {field('email', 'Email', <input {...p('email')} type="email" autoComplete="email" />)}
      <p className="text-sm text-muted md:col-span-2">Cần ít nhất một trong hai: số điện thoại hoặc email.</p>
      {field('preferredChannel', 'Kênh muốn được liên hệ', <select {...p('preferredChannel')}><option value="">Không yêu cầu</option><option value="phone">Điện thoại</option><option value="email">Email</option><option value="zalo">Zalo</option></select>)}
      {field('organization', 'Trường / tổ chức', <input {...p('organization')} />)}
      {field('region', 'Khu vực', <select {...p('region')}><option value="">—</option>{options(REGIONS)}<option value="other">Khác</option></select>)}
      {field('gradeBand', 'Khối lớp', <select {...p('gradeBand')} defaultValue={grade && grade in GRADE_BANDS ? grade : ''}><option value="">—</option>{options(GRADE_BANDS)}</select>)}
      {field('groupSize', 'Số người dự kiến', <input {...p('groupSize')} inputMode="numeric" />)}
      {field('desiredTime', 'Thời gian mong muốn', <input {...p('desiredTime')} placeholder="Ví dụ: tháng 3" />)}
      <div className="md:col-span-2">{field('need', 'Nhu cầu của bạn *', <textarea {...p('need')} rows={4} maxLength={1000} />)}
        <p className="mt-1 text-sm text-muted">Vui lòng không ghi tên, ảnh, vị trí hay thông tin sức khỏe của trẻ.</p></div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute left-[-9999px]" />
      <div className="md:col-span-2">
        <label className="flex min-h-11 items-start gap-2"><input type="checkbox" name="consent" className="mt-1 size-5" /> <span>Tôi đồng ý để SataGo dùng thông tin này để liên hệ tư vấn, theo <Link className="underline" href="/chinh-sach/quyen-rieng-tu">chính sách quyền riêng tư</Link>. *</span></label>
        {errors.consent && <p className="text-sm text-danger">{errors.consent}</p>}
        <label className="flex min-h-11 items-start gap-2"><input type="checkbox" name="marketing" className="mt-1 size-5" /> <span>Tôi muốn nhận thêm thông tin từ SataGo (không bắt buộc).</span></label>
      </div>
      {message && <p role="alert" className="text-danger md:col-span-2">{message}</p>}
      <div className="md:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu tư vấn'}</button></div>
    </form>
  );
}
