import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { DETECTORS, EXPERIMENT } from '@/config/business';
import { kindSpec } from '@/config/fields';
import { db } from '@/db/client';
import { agentRuns, entries, experiments, findings, lessons, revisions, searchMetrics } from '@/db/schema';
import { audit } from '../audit';
import { listPublished, publishRevision } from '../entries';
import { conflict, invalid, notFound } from '../errors';
import { addDays, day, pageStats } from '../metrics';
import { addLesson } from '../rag';
import { requirePermission, type Actor } from '../rbac';
import { decide, detect, TESTABLE, METRIC_LABELS } from './detectors';

/** THU THẬP → PHÂN TÍCH → NHẬN DIỆN. Mỗi lần chạy chỉ một nguồn gốc dữ liệu. */
export async function analyze(origin: 'real' | 'test', now = new Date()) {
  const from = addDays(now, -DETECTORS.windowDays), end = addDays(now, 1);
  const [current, previous] = await Promise.all([pageStats(from, end, origin), pageStats(addDays(from, -DETECTORS.windowDays), from, origin)]);
  const queries = await db.select({ query: searchMetrics.query, path: searchMetrics.path, impressions: sql<number>`sum(impressions)::int` }).from(searchMetrics)
    .where(and(eq(searchMetrics.origin, origin), gte(searchMetrics.day, day(from)), lt(searchMetrics.day, day(end)))).groupBy(searchMetrics.query, searchMetrics.path);
  const content = origin === 'real' ? (await listPublished(['article', 'topic', 'program', 'destination'])).filter((p) => p.origin === 'real') : [];
  const agents = await db.select({
    code: agentRuns.agentCode, runs: sql<number>`count(*)::int`, accepted: sql<number>`count(*) filter (where review_status = 'accepted')::int`,
    reviewed: sql<number>`count(*) filter (where review_status <> 'pending')::int`, cost: sql<number>`coalesce(sum(cost_usd),0)`,
  }).from(agentRuns).where(and(eq(agentRuns.origin, origin), gte(agentRuns.createdAt, from))).groupBy(agentRuns.agentCode);
  const found = detect({ current, previous, queries, agents: agents.map((a) => ({ ...a, cost: Number(a.cost) })), now,
    pages: content.map((p) => ({ path: kindSpec(p.kind).path(p.slug), title: p.data.title, updatedAt: p.updatedAt })) });
  for (const f of found) {
    await db.insert(findings).values({ ...f, origin }).onConflictDoUpdate({ target: [findings.key, findings.origin], set: { message: f.message, evidence: f.evidence } });
  }
  return found;
}

async function entryForPath(path: string) {
  for (const p of await listPublished(['article', 'topic', 'program', 'destination', 'category'])) if (kindSpec(p.kind).path(p.slug) === path) {
    const [entry] = await db.select().from(entries).where(eq(entries.id, p.id));
    const [rev] = await db.select().from(revisions).where(eq(revisions.id, entry.publishedRevisionId!));
    return { entry, rev };
  }
  return null;
}
const clip = (v: string, n: number) => (v.length <= n ? v : `${v.slice(0, n - 1).trimEnd()}…`);

/** ĐỀ XUẤT: tạo thử nghiệm với giả thuyết, dữ liệu gốc và thay đổi cụ thể. */
export async function propose(actor: Actor | null, findingId: string, now = new Date()) {
  if (actor) requirePermission(actor, 'seo.edit');
  const [f] = await db.select().from(findings).where(eq(findings.id, findingId));
  if (!f) throw notFound();
  if (!TESTABLE.includes(f.detector)) throw invalid('Phát hiện này cần xử lý thủ công (cập nhật hoặc gộp nội dung).');
  const target = await entryForPath(f.subject);
  if (!target) throw invalid('Trang này không sửa được từ CMS.');
  const [busy] = await db.select().from(experiments).where(and(eq(experiments.path, f.subject), sql`status in ('proposed','running')`));
  if (busy) throw conflict('Trang này đang có một thử nghiệm mở.');
  const d = target.rev.data;
  let changes: Record<string, any>, metric: string, hypothesis: string;
  if (f.detector === 'low_ctr') {
    metric = 'ctr';
    changes = { metaTitle: clip(`${d.title} | Gợi ý cho nhà trường và ba mẹ`, 70), metaDescription: clip(`${d.summary} Xem mục tiêu học tập và cách chuẩn bị.`, 170) };
    hypothesis = 'Tiêu đề và mô tả nêu rõ đối tượng, lợi ích sẽ tăng tỷ lệ nhấp.';
  } else if (f.detector === 'near_page_one') {
    metric = 'position';
    const others = (await listPublished(['article', 'topic'])).filter((p) => p.id !== target.entry.id && (p.origin === 'real' || target.entry.origin === 'sample')).slice(0, 3);
    if (!others.length || !('body' in d)) throw invalid('Chưa có trang liên quan để liên kết.');
    changes = { body: `${d.body}\n\n## Đọc thêm\n\n${others.map((p) => `- [${p.data.title}](${kindSpec(p.kind).path(p.slug)})`).join('\n')}` };
    hypothesis = 'Bổ sung liên kết nội bộ cùng chủ đề sẽ cải thiện vị trí.';
  } else {
    metric = 'cta_rate';
    changes = { ctaLabel: 'Nhận đề xuất chương trình theo khối lớp', ctaHref: '/tu-van?role=school' };
    hypothesis = 'Nút kêu gọi cụ thể theo nhu cầu sẽ tăng tỷ lệ bấm.';
  }
  const base = (await pageStats(addDays(now, -DETECTORS.windowDays), addDays(now, 1), f.origin)).get(f.subject) ?? { impressions: 0, clicks: 0, position: null, views: 0, ctaClicks: 0, leads: 0 };
  const [exp] = await db.insert(experiments).values({ findingId, path: f.subject, entryId: target.entry.id, hypothesis, metric, changes, baseline: base as any, origin: f.origin, baseRevisionId: target.rev.id, createdBy: actor?.id }).returning();
  if (actor) await audit(actor, 'experiment.propose', exp.id);
  return exp;
}

async function publishData(actor: Actor, entryId: string, data: Record<string, any>, note: string) {
  const [entry] = await db.select().from(entries).where(eq(entries.id, entryId));
  const [{ v }] = await db.select({ v: sql<number>`max(version)::int` }).from(revisions).where(eq(revisions.entryId, entryId));
  const [rev] = await db.insert(revisions).values({ entryId, version: v + 1, data, status: 'approved', authorId: null, approvedBy: actor.id, approvedAt: new Date(), note }).returning();
  await publishRevision(entry, rev);
  await db.update(entries).set({ latestRevisionId: rev.id }).where(eq(entries.id, entryId));
  return rev;
}

/** THỬ: người có quyền xuất bản duyệt áp dụng. */
export async function applyExperiment(actor: Actor, id: string, now = new Date()) {
  requirePermission(actor, 'entry.publish');
  const [exp] = await db.select().from(experiments).where(eq(experiments.id, id));
  if (!exp || exp.status !== 'proposed') throw conflict('Thử nghiệm không ở trạng thái chờ áp dụng.');
  const [entry] = await db.select().from(entries).where(eq(entries.id, exp.entryId!));
  if (exp.origin === 'test' && entry.origin !== 'sample') throw conflict('Thử nghiệm bằng dữ liệu kiểm thử chỉ được đụng vào nội dung mẫu.');
  if (entry.publishedRevisionId !== exp.baseRevisionId) throw conflict('Nội dung đã đổi sau khi đề xuất. Hãy tạo đề xuất mới.');
  const [base] = await db.select().from(revisions).where(eq(revisions.id, exp.baseRevisionId!));
  const rev = await publishData(actor, entry.id, { ...base.data, ...exp.changes }, `Thử nghiệm ${id.slice(0, 8)}`);
  await db.update(experiments).set({ status: 'running', newRevisionId: rev.id, approvedBy: actor.id, startedOn: day(now) }).where(eq(experiments.id, id));
  await audit(actor, 'experiment.apply', id);
}

export async function rejectExperiment(actor: Actor, id: string) {
  requirePermission(actor, 'seo.edit');
  await db.update(experiments).set({ status: 'rejected' }).where(and(eq(experiments.id, id), eq(experiments.status, 'proposed')));
  await audit(actor, 'experiment.reject', id);
}

/** ĐO → HỌC → CẢI TIẾN: so trước/sau, giữ hoặc khôi phục, ghi bài học. */
export async function measureExperiment(actor: Actor, id: string, now = new Date()) {
  requirePermission(actor, 'entry.publish');
  const [exp] = await db.select().from(experiments).where(eq(experiments.id, id));
  if (!exp || exp.status !== 'running') throw conflict('Chỉ đo được thử nghiệm đang chạy.');
  const after = (await pageStats(addDays(new Date(exp.startedOn!), 1), addDays(now, 1), exp.origin)).get(exp.path) ?? { impressions: 0, clicks: 0, position: null, views: 0, ctaClicks: 0, leads: 0 };
  const [entry] = await db.select().from(entries).where(eq(entries.id, exp.entryId!));
  let d = decide(exp.metric, exp.baseline as any, after, EXPERIMENT);
  if (entry.publishedRevisionId !== exp.newRevisionId) d = { verdict: 'inconclusive', lift: null, reason: 'Nội dung đã bị sửa trong lúc thử, không so sánh được.' };
  else if (d.lift === null && d.reason.startsWith('Chưa đủ')) return { ...d, pending: true };
  if (d.verdict === 'rolled_back') {
    const [base] = await db.select().from(revisions).where(eq(revisions.id, exp.baseRevisionId!));
    await publishData(actor, entry.id, base.data, `Khôi phục sau thử nghiệm ${id.slice(0, 8)}`);
  }
  await db.update(experiments).set({ status: d.verdict, result: { ...after, lift: d.lift } as any, measuredAt: now }).where(eq(experiments.id, id));
  const text = `${METRIC_LABELS[exp.metric]} trên ${exp.path}: ${d.reason} Giả thuyết: ${exp.hypothesis}`;
  await db.insert(lessons).values({ experimentId: id, outcome: d.verdict, text, origin: exp.origin });
  if (exp.origin === 'real') await addLesson(`bai-hoc-${id.slice(0, 8)}`, text);
  if (exp.findingId && d.verdict === 'kept') await db.update(findings).set({ status: 'resolved' }).where(eq(findings.id, exp.findingId));
  await audit(actor, `experiment.${d.verdict}`, id, { lift: d.lift });
  return { ...d, pending: false };
}

/** Khôi phục thủ công một thử nghiệm đang chạy hoặc chưa rõ kết quả. */
export async function rollbackExperiment(actor: Actor, id: string) {
  requirePermission(actor, 'entry.publish');
  const [exp] = await db.select().from(experiments).where(eq(experiments.id, id));
  if (!exp || !['running', 'inconclusive', 'kept'].includes(exp.status)) throw conflict('Không khôi phục được thử nghiệm này.');
  const [entry] = await db.select().from(entries).where(eq(entries.id, exp.entryId!));
  if (entry.publishedRevisionId !== exp.newRevisionId) throw conflict('Nội dung đã được xuất bản bản khác, hãy sửa trong CMS.');
  const [base] = await db.select().from(revisions).where(eq(revisions.id, exp.baseRevisionId!));
  await publishData(actor, entry.id, base.data, `Khôi phục thủ công ${id.slice(0, 8)}`);
  await db.update(experiments).set({ status: 'rolled_back' }).where(eq(experiments.id, id));
  await audit(actor, 'experiment.rollback', id);
}

export async function loopOverview() {
  const [f, e, l] = await Promise.all([
    db.select().from(findings).where(eq(findings.status, 'open')).orderBy(desc(findings.createdAt)).limit(50),
    db.select().from(experiments).orderBy(desc(experiments.createdAt)).limit(30),
    db.select().from(lessons).orderBy(desc(lessons.createdAt)).limit(20),
  ]);
  return { findings: f, experiments: e, lessons: l };
}
