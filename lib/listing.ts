import type { Published } from './entries';

const has = (v: unknown, x: string) => (Array.isArray(v) ? v.includes(x) : v === x);
/** Lọc, sắp xếp, phân trang danh sách đã xuất bản. */
export function filterList(items: Published[], p: Record<string, string | undefined>, keys: Record<string, string>, size = 9) {
  let out = items.filter((i) => Object.entries(keys).every(([param, field]) => !p[param] || has(i.data[field], p[param]!)));
  if (p.sort === 'title') out = [...out].sort((a, b) => a.data.title.localeCompare(b.data.title, 'vi'));
  const pages = Math.max(1, Math.ceil(out.length / size));
  const page = Math.min(pages, Math.max(1, Number.parseInt(p.page ?? '1') || 1));
  return { total: out.length, page, pages, items: out.slice((page - 1) * size, page * size) };
}
