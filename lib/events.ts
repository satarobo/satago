import { z } from 'zod';
import { CHANNELS } from '@/config/business';
import { db } from '@/db/client';
import { events } from '@/db/schema';

export const CLIENT_EVENTS = ['page_view', 'search_submit', 'filter_apply', 'view_program', 'view_destination', 'view_article', 'view_hub', 'cta_click', 'form_start', 'lead_submit_error', 'internal_link_click', 'article_scroll_75', 'engaged_30s'] as const;
const PROP_KEYS = ['slug', 'cta', 'grade', 'theme', 'region', 'duration', 'results', 'code'];

export const eventInput = z.object({
  name: z.enum(CLIENT_EVENTS), path: z.string().regex(/^\/[\w\-./]*$/).max(200), sessionId: z.string().regex(/^[\w-]{0,60}$/).default(''),
  channel: z.enum(CHANNELS).default('unknown'), props: z.record(z.string(), z.union([z.string().max(80), z.number()])).default({}),
});

/** Chỉ lưu khoá đã khai báo; không nhận nội dung tự do để tránh lọt thông tin cá nhân. */
export async function recordEvent(raw: unknown, origin = 'real') {
  const v = eventInput.parse(raw);
  const props = Object.fromEntries(Object.entries(v.props).filter(([k, val]) => PROP_KEYS.includes(k) && !(typeof val === 'string' && /@|\d{8,}/.test(val))));
  await db.insert(events).values({ ...v, props, origin });
}
