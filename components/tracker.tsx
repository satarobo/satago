'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

const CHANNELS = ['SG01', 'SG02', 'SG03', 'SG04', 'SG05'];
const read = (s: Storage, k: string) => { try { return JSON.parse(s.getItem(k) ?? 'null'); } catch { return null; } };

export function touches() {
  let last = read(sessionStorage, 'sg_touch');
  const q = new URLSearchParams(location.search);
  const src = q.get('utm_source') ?? '';
  if (!last || src) {
    const ref = document.referrer && new URL(document.referrer).host !== location.host ? new URL(document.referrer).host : '';
    const channel = CHANNELS.includes(src) ? src : src ? 'other' : /google|bing|coccoc/.test(ref) ? 'organic' : ref ? 'other' : 'direct';
    last = { channel, source: src.slice(0, 60), medium: (q.get('utm_medium') ?? '').slice(0, 60), campaign: (q.get('utm_campaign') ?? '').slice(0, 60), landing: location.pathname.slice(0, 120) };
    sessionStorage.setItem('sg_touch', JSON.stringify(last));
  }
  if (!read(localStorage, 'sg_first')) localStorage.setItem('sg_first', JSON.stringify(last));
  return { firstTouch: read(localStorage, 'sg_first'), lastTouch: last };
}

export function track(name: string, props: Record<string, string | number> = {}) {
  let sessionId = sessionStorage.getItem('sg_sid');
  if (!sessionId) { sessionId = crypto.randomUUID(); sessionStorage.setItem('sg_sid', sessionId); }
  const body = JSON.stringify({ name, path: location.pathname, sessionId, channel: touches().lastTouch.channel, props });
  fetch('/api/v1/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

export function Tracker() {
  const path = usePathname();
  useEffect(() => {
    track('page_view');
    const click = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-cta],[data-event]');
      if (el) track(el.dataset.event ?? 'cta_click', el.dataset.cta ? { cta: el.dataset.cta.slice(0, 60) } : {});
    };
    let scrolled = false;
    const scroll = () => {
      const a = document.querySelector('[data-article]');
      if (a && !scrolled && a.getBoundingClientRect().top + a.clientHeight * 0.75 < innerHeight) { scrolled = true; track('article_scroll_75'); }
    };
    const timer = setTimeout(() => document.visibilityState === 'visible' && track('engaged_30s'), 30000);
    document.addEventListener('click', click);
    addEventListener('scroll', scroll, { passive: true });
    return () => { clearTimeout(timer); document.removeEventListener('click', click); removeEventListener('scroll', scroll); };
  }, [path]);
  return null;
}
export function ViewEvent({ name, slug }: { name: string; slug: string }) {
  useEffect(() => { track(name, { slug }); }, [name, slug]);
  return null;
}
