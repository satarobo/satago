import { kindSpec, type Kind } from '@/config/fields';
import { searchPublished } from './entries';
import { fail, ok } from './http';

/** API đọc công khai: chỉ bản đã xuất bản, phân trang bằng cursor. */
export const listRoute = (kinds: Kind[]) => async (req: Request) => {
  try {
    const q = new URL(req.url).searchParams;
    const all = await searchPublished((q.get('q') ?? '').slice(0, 100), kinds);
    const start = Math.max(0, Number.parseInt(q.get('cursor') ?? '0') || 0), limit = Math.min(50, Math.max(1, Number.parseInt(q.get('limit') ?? '20') || 20));
    const items = all.slice(start, start + limit).map((i) => ({ kind: i.kind, slug: i.slug, path: kindSpec(i.kind).path(i.slug), title: i.data.title, summary: i.data.summary ?? '', sample: i.origin === 'sample' }));
    return ok(items, 200, start + limit < all.length ? String(start + limit) : null);
  } catch (e) { return fail(e); }
};
