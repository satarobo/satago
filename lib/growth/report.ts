import { and, eq, gte, sql } from 'drizzle-orm';
import { GROWTH } from '@/config/growth';
import { db } from '@/db/client';
import { findings, keywords, leads } from '@/db/schema';
import { listPublished } from '../entries';
import { getSetting, siteUrl } from '../settings';
import { isPublicSite } from './indexing';
import { currentLessons } from './learn';
import { rankReport } from './optimize';
import { latestSpy } from './spy';
import { vnAt, vnClock, vnDay } from './time';
import { todayPlan } from './writer';

const STATUS: Record<string, string> = { planned: 'chờ viết', drafting: 'đang viết', review: 'CHỜ DUYỆT', approved: 'đã hẹn đăng', published: 'đã đăng', held: 'không đạt', skipped: 'bỏ qua' };

export async function todo(now = new Date()) {
  const out: string[] = [];
  const plan = await todayPlan(vnDay(now));
  const waiting = plan.filter((p) => p.status === 'review').length;
  if (waiting) out.push(`Duyệt ${waiting} bài đang chờ (/vieclam).`);
  if (!isPublicSite()) out.push('Đưa web lên tên miền thật (https): hiện web chỉ chạy trên máy nên Google chưa thấy bài nào.');
  if (!(await rankReport(now)).length) out.push('Nối Google Search Console hoặc nhập CSV ở SEO Center để có thứ hạng thật.');
  for (const s of (await latestSpy()).suggestions.slice(0, 3)) out.push(`[${s.kind}] ${s.text}`);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(leads).where(eq(leads.status, 'new'));
  if (n) out.push(`Liên hệ ${n} khách mới trong CRM (${siteUrl()}/admin/crm).`);
  return out;
}

/** Báo cáo chỉ có số đếm và tiêu đề bài, không có thông tin khách hàng. */
export async function buildReport(now = new Date()) {
  const day = vnDay(now), start = vnAt(day, '00:00');
  const [plan, ranks, lessons, trends, published] = await Promise.all([todayPlan(day), rankReport(now), currentLessons(), getSetting<{ items: { title: string }[] }>('trends_latest', { items: [] }), listPublished(['article'])]);
  const [[{ kw }], [{ gift }], [{ lead }], [{ open }]] = await Promise.all([
    db.select({ kw: sql<number>`count(*)::int` }).from(keywords).where(and(eq(keywords.origin, 'real'), gte(keywords.createdAt, start))),
    db.select({ gift: sql<number>`count(*)::int` }).from(leads).where(and(gte(leads.createdAt, start), sql`${leads.idempotencyKey} like 'qua:%'`)),
    db.select({ lead: sql<number>`count(*)::int` }).from(leads).where(gte(leads.createdAt, start)),
    db.select({ open: sql<number>`count(*)::int` }).from(findings).where(eq(findings.status, 'open')),
  ]);
  const slugs = new Map(published.map((a) => [a.id, a.slug]));
  const calls = await getSetting<number>(`cli_calls:${new Date().toISOString().slice(0, 10)}`, 0);
  const lines = [
    `📊 SataGo · ${day.split('-').reverse().join('/')} ${vnClock(now)}`, '',
    `Bài hôm nay: ${plan.filter((p) => p.status === 'published').length}/${GROWTH.articlesPerDay} đã đăng`,
    ...plan.map((p) => `• ${p.slot} ${STATUS[p.status] ?? p.status}${p.score ? ` ${p.score}/100` : ''}: ${p.title ?? p.keyword}${p.entryId && slugs.has(p.entryId) ? `\n  ${siteUrl()}/kien-thuc/${slugs.get(p.entryId)}` : ''}`),
    '', `Khách mới hôm nay: ${lead} (trong đó nhận quà: ${gift})`, `Từ khóa mới hôm nay: ${kw}`,
    ranks.length ? `Thứ hạng (7 ngày):\n${ranks.slice(0, 8).map((r) => `• ${r.query}: ${r.position.toFixed(1)}${r.previous ? ` (trước ${r.previous.toFixed(1)})` : ''}`).join('\n')}` : 'Thứ hạng: chưa có dữ liệu Search Console.',
    open ? `Trang cần tối ưu: ${open}` : '',
    trends.items.length ? `Xu hướng 72h:\n${trends.items.slice(0, 4).map((t) => `• ${t.title}`).join('\n')}` : '',
    lessons.version ? `Bài học tự rút (bản ${lessons.version}): ${lessons.lessons.slice(0, 2).join(' | ')}` : '',
    `Lượt gọi AI hôm nay: ${calls}/${GROWTH.cliDailyCalls}`,
    '', 'Việc nên làm:', ...(await todo(now)).map((t, i) => `${i + 1}. ${t}`),
  ];
  return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n').slice(0, 3900);
}
