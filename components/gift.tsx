'use client';
import { useEffect, useRef, useState } from 'react';
import { GROWTH } from '@/config/growth';

const GIFT = 'Kỹ năng đi du lịch trải nghiệm cùng gia đình';

function GiftForm({ idPrefix }: { idPrefix: string }) {
  const [state, setState] = useState<{ error?: string; download?: string; busy?: boolean }>({});
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState({ busy: true });
    try {
      const res = await fetch('/api/v1/gift', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.get('name'), email: f.get('email'), consent: f.get('consent') === 'on', marketing: f.get('marketing') === 'on', website: f.get('website'), page: location.pathname }) });
      const body = await res.json();
      if (!res.ok) return setState({ error: Object.values(body.error?.field_errors ?? {}).join(' ') || body.error?.message || 'Chưa gửi được.' });
      localStorage.setItem('gift', 'done');
      setState({ download: (body.data ?? body).download });
    } catch { setState({ error: 'Mất kết nối, bạn thử lại nhé.' }); }
  }
  if (state.download) return <p role="status" className="mt-4">Cảm ơn bạn. <a className="btn-primary mt-2" href={state.download} download>Tải cẩm nang (PDF)</a></p>;
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3">
      <label className="text-sm font-medium" htmlFor={`${idPrefix}-n`}>Họ và tên</label><input id={`${idPrefix}-n`} name="name" required minLength={2} autoComplete="name" className="input -mt-2" />
      <label className="text-sm font-medium" htmlFor={`${idPrefix}-e`}>Email</label><input id={`${idPrefix}-e`} name="email" type="email" required autoComplete="email" className="input -mt-2" />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label className="flex gap-2 text-sm"><input type="checkbox" name="consent" required /> <span>Tôi đồng ý để SataGo lưu tên, email để gửi quà và liên hệ (<a className="underline" href="/chinh-sach/quyen-rieng-tu">chính sách</a>).</span></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="marketing" /> <span>Gửi cho tôi bài viết mới (không bắt buộc).</span></label>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <button className="btn-primary" disabled={state.busy}>Nhận quà tặng</button>
    </form>
  );
}

export function GiftCard() {
  return <aside aria-label="Quà tặng" className="mt-8 rounded-2xl border border-line bg-soft p-6"><p className="badge">Quà tặng miễn phí</p><p className="h3 mt-2">Cẩm nang: {GIFT}</p><GiftForm idPrefix="card" /></aside>;
}

/** Hiện khi đã đọc một phần bài; đóng thì một thời gian sau mới hỏi lại (config/growth). */
export function GiftPopup() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const until = localStorage.getItem('gift');
    if (until === 'done' || Number(until) > Date.now()) return;
    let shown = false;
    const show = () => { if (shown || document.activeElement?.matches('input,textarea')) return; shown = true; ref.current?.showModal(); };
    const onScroll = () => { if ((window.scrollY + window.innerHeight) / document.body.scrollHeight > GROWTH.popup.scrollRatio && window.scrollY > 300) show(); };
    const timer = setTimeout(show, GROWTH.popup.delaySeconds * 1000);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(timer); window.removeEventListener('scroll', onScroll); };
  }, []);
  const snooze = () => { if (localStorage.getItem('gift') !== 'done') localStorage.setItem('gift', String(Date.now() + GROWTH.popup.snoozeDays * 86400_000)); };
  return (
    <dialog ref={ref} onClose={snooze} aria-label="Quà tặng" className="m-auto w-[min(92vw,460px)] rounded-[20px] p-6 text-ink backdrop:bg-ink/60">
      <div className="flex items-start justify-between gap-3"><p className="badge">Quà tặng miễn phí</p><button type="button" className="btn-sm" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button></div>
      <p className="h3 mt-3">Cẩm nang: {GIFT}</p>
      <p className="mt-1 text-sm text-muted">Danh sách chuẩn bị, cách giao việc cho con theo tuổi và câu hỏi trò chuyện sau chuyến đi.</p>
      <GiftForm idPrefix="pop" />
    </dialog>
  );
}
