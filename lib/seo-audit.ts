import { kindSpec } from '@/config/fields';
import { flatten } from './content-guard';
import { listPublished } from './entries';

export type AuditIssue = { path: string; level: 'cao' | 'vừa' | 'thấp'; message: string };

/** Kiểm tra kỹ thuật trên nội dung đã xuất bản + gợi ý liên kết nội bộ. */
export async function seoAudit() {
  const all = await listPublished(['category', 'program', 'destination', 'topic', 'article', 'page', 'job', 'policy', 'faq']);
  const known = new Set(['/', '/chuong-trinh', '/nha-truong', '/phu-huynh', '/diem-den', '/kien-thuc', '/tu-van', '/lien-he', '/hop-tac', '/hoi-dap', '/tuyen-dung', '/tim-kiem', ...all.map((e) => kindSpec(e.kind).path(e.slug))]);
  const issues: AuditIssue[] = [], inbound = new Map<string, number>(), titles = new Map<string, string[]>();
  for (const e of all) {
    if (e.kind === 'faq') continue;
    const path = kindSpec(e.kind).path(e.slug), d = e.data;
    const title = d.metaTitle || d.title, desc = d.metaDescription || d.summary || '';
    titles.set(title, [...(titles.get(title) ?? []), path]);
    if (title.length > 70) issues.push({ path, level: 'thấp', message: `Thẻ tiêu đề dài ${title.length} ký tự.` });
    if (desc.length < 50) issues.push({ path, level: 'vừa', message: 'Mô tả ngắn hơn 50 ký tự.' });
    if (desc.length > 170) issues.push({ path, level: 'thấp', message: 'Mô tả dài hơn 170 ký tự.' });
    if (e.kind === 'article' && (d.body?.length ?? 0) < 600) issues.push({ path, level: 'vừa', message: 'Nội dung mỏng (dưới 600 ký tự).' });
    const links = [...flatten(d).matchAll(/\]\((\/[^)\s?#]*)/g)].map((m) => m[1]);
    if (d.ctaHref) links.push(d.ctaHref.split(/[?#]/)[0]);
    for (const l of links) {
      if (!known.has(l)) issues.push({ path, level: 'cao', message: `Liên kết nội bộ hỏng: ${l}` });
      inbound.set(l, (inbound.get(l) ?? 0) + 1);
    }
  }
  for (const [t, paths] of titles) if (paths.length > 1) for (const path of paths) issues.push({ path, level: 'vừa', message: `Trùng thẻ tiêu đề “${t}”.` });
  const articles = all.filter((e) => e.kind === 'article');
  const suggestions = articles.flatMap((a) => articles.filter((b) => b.id !== a.id && a.data.topic && a.data.topic === b.data.topic && !flatten(a.data).includes(`/kien-thuc/${b.slug}`))
    .slice(0, 2).map((b) => ({ from: `/kien-thuc/${a.slug}`, to: `/kien-thuc/${b.slug}`, anchor: b.data.title as string })));
  return { checked: all.length, issues, suggestions, notLinked: articles.filter((a) => !inbound.get(`/kien-thuc/${a.slug}`)).map((a) => `/kien-thuc/${a.slug}`) };
}
