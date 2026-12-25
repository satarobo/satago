import { and, desc, eq, sql } from 'drizzle-orm';
import { kindSpec, type Kind } from '@/config/fields';
import { db } from '@/db/client';
import { entries, redirects, revisions } from '@/db/schema';
import { audit } from './audit';
import { flatten, guardContent } from './content-guard';
import { conflict, invalid, isUniqueViolation, notFound } from './errors';
import { can, requirePermission, type Actor } from './rbac';
import { showSample } from './settings';
import { normalize, slugify } from './text';

const perm = (kind: string, what: 'read' | 'edit') => `${kindSpec(kind).area}.${what}` as const;

export type Published = { id: string; kind: Kind; slug: string; origin: string; publishedAt: Date | null; updatedAt: Date; data: Record<string, any> };

/** Dữ liệu mẫu theo công tắc; điểm đến thật chưa xác minh thực địa thì không công khai ở bất kỳ đâu. */
const visible = (r: Published) => (r.origin === 'real' ? r.kind !== 'destination' || !!r.data.verified : showSample());

/** Chỉ trả về phiên bản đã xuất bản. Dữ liệu mẫu chỉ hiện khi bật SHOW_SAMPLE_DATA. */
export async function listPublished(kinds: Kind[]): Promise<Published[]> {
  const rows = await db.select({ id: entries.id, kind: entries.kind, slug: entries.slug, origin: entries.origin, publishedAt: entries.publishedAt, updatedAt: entries.updatedAt, data: revisions.data })
    .from(entries).innerJoin(revisions, eq(revisions.id, entries.publishedRevisionId))
    .where(and(eq(entries.archived, false), sql`${entries.kind} in (${sql.join(kinds.map((k) => sql`${k}`), sql`, `)})`))
    .orderBy(desc(entries.publishedAt), entries.slug);
  return (rows as Published[]).filter(visible);
}
export async function getPublished(namespace: string, slug: string): Promise<Published | null> {
  const [row] = await db.select({ id: entries.id, kind: entries.kind, slug: entries.slug, origin: entries.origin, publishedAt: entries.publishedAt, updatedAt: entries.updatedAt, data: revisions.data })
    .from(entries).innerJoin(revisions, eq(revisions.id, entries.publishedRevisionId))
    .where(and(eq(entries.namespace, namespace), eq(entries.slug, slug), eq(entries.archived, false)));
  if (!row || !visible(row as Published)) return null;
  return row as Published;
}
export async function searchPublished(query: string, kinds: Kind[]) {
  const words = normalize(query).split(' ').filter(Boolean).slice(0, 8);
  const all = await listPublished(kinds);
  if (!words.length) return all;
  return all.filter((e) => { const hay = normalize(flatten(e.data)); return words.every((w) => hay.includes(w)); });
}

export async function getForEdit(actor: Actor, id: string) {
  const [entry] = await db.select().from(entries).where(eq(entries.id, id));
  if (!entry) throw notFound();
  requirePermission(actor, perm(entry.kind, 'read'));
  const history = await db.select().from(revisions).where(eq(revisions.entryId, id)).orderBy(desc(revisions.version));
  return { entry, latest: history[0], history, published: history.find((r) => r.id === entry.publishedRevisionId) ?? null };
}

export async function createEntry(actor: Actor, kind: Kind, slugInput: string, data: Record<string, any>, origin = 'real') {
  requirePermission(actor, perm(kind, 'edit'));
  const slug = slugify(slugInput || data.title || '');
  if (!slug) throw invalid('Cần tiêu đề hoặc đường dẫn.', { slug: 'Bắt buộc' });
  await assertUniqueCode(kind, data, null);
  if (kind === 'landing' && !['nha-truong', 'phu-huynh'].includes(slug)) throw invalid('Trang đích chỉ có hai đường dẫn: nha-truong và phu-huynh.', { slug: 'Không có trang' });
  try {
    return await db.transaction(async (tx) => {
      const [entry] = await tx.insert(entries).values({ kind, namespace: kindSpec(kind).namespace, slug, origin }).returning();
      const [rev] = await tx.insert(revisions).values({ entryId: entry.id, version: 1, data, authorId: actor.id }).returning();
      await tx.update(entries).set({ latestRevisionId: rev.id }).where(eq(entries.id, entry.id));
      return { ...entry, latestRevisionId: rev.id };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict(`Đường dẫn “${slug}” đã được dùng.`);
    throw e;
  }
}

async function assertUniqueCode(kind: string, data: Record<string, any>, selfId: string | null) {
  if (kind !== 'program' || !data.code) return;
  const rows = await db.select({ id: entries.id, data: revisions.data }).from(entries).innerJoin(revisions, eq(revisions.id, entries.latestRevisionId)).where(eq(entries.kind, 'program'));
  if (rows.some((r) => r.id !== selfId && String(r.data.code ?? '').toLowerCase() === String(data.code).toLowerCase())) throw conflict(`Mã “${data.code}” đã dùng cho chương trình khác.`);
}

/** Mỗi lần lưu tạo phiên bản mới ở trạng thái nháp; bản đã xuất bản không đổi. */
export async function saveRevision(actor: Actor, id: string, expectedVersion: number, data: Record<string, any>, note?: string) {
  const { entry, latest } = await getForEdit(actor, id);
  requirePermission(actor, perm(entry.kind, 'edit'));
  if (latest.version !== expectedVersion) throw conflict('Có người đã lưu phiên bản mới hơn. Tải lại trang trước khi sửa.');
  await assertUniqueCode(entry.kind, data, id);
  try {
    const [rev] = await db.insert(revisions).values({ entryId: id, version: latest.version + 1, data, authorId: actor.id, note }).returning();
    await db.update(entries).set({ latestRevisionId: rev.id, updatedAt: new Date() }).where(eq(entries.id, id));
    await audit(actor, 'entry.save', id, { version: rev.version });
    return rev;
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict('Có người vừa lưu cùng lúc. Tải lại trang.');
    throw e;
  }
}

export type Action = 'advance' | 'back' | 'hold' | 'publish' | 'schedule' | 'unpublish';

export async function transition(actor: Actor, id: string, revisionId: string, action: Action, scheduledAt?: Date) {
  const { entry, latest, history } = await getForEdit(actor, id);
  const rev = history.find((r) => r.id === revisionId);
  if (!rev) throw notFound('Không tìm thấy phiên bản.');
  if (action !== 'unpublish' && rev.id !== latest.id) throw conflict('Phiên bản này đã bị thay thế. Thao tác trên phiên bản mới nhất.');
  const spec = kindSpec(entry.kind);
  const set = (status: string, extra: Partial<typeof revisions.$inferInsert> = {}) => db.update(revisions).set({ status, ...extra }).where(eq(revisions.id, rev.id));

  if (action === 'unpublish') {
    requirePermission(actor, 'entry.publish');
    await db.update(entries).set({ publishedRevisionId: null, publishedAt: null, searchText: '', updatedAt: new Date() }).where(eq(entries.id, id));
  } else if (action === 'hold') {
    if (!can(actor, 'entry.review')) requirePermission(actor, perm(entry.kind, 'edit'));
    await set('hold', { approvedBy: null, approvedAt: null });
  } else if (action === 'back') {
    requirePermission(actor, 'entry.review');
    await set('draft', { approvedBy: null, approvedAt: null, scheduledAt: null });
  } else if (action === 'advance') {
    const from = spec.steps.indexOf(rev.status === 'hold' ? 'draft' : rev.status);
    const next = spec.steps[from + 1];
    if (from < 0 || !next || next === 'published') throw conflict('Phiên bản này không thể chuyển bước.');
    if (from === 0) requirePermission(actor, perm(entry.kind, 'edit'));
    else requirePermission(actor, 'entry.review');
    if (next === 'approved') {
      if (rev.authorId && rev.authorId === actor.id && actor.role !== 'owner') throw conflict('Người soạn không được tự duyệt phiên bản của mình.');
      const hard = guardContent(entry.kind, rev.data).filter((i) => i.hard);
      if (hard.length) throw invalid(`Chưa đạt để duyệt: ${hard.map((i) => i.message).join(' ')}`);
      await set('approved', { approvedBy: actor.id, approvedAt: new Date() });
    } else await set(next);
  } else {
    requirePermission(actor, 'entry.publish');
    if (rev.status !== 'approved' && rev.status !== 'scheduled') throw conflict('Chỉ xuất bản được phiên bản đã duyệt.');
    if (action === 'schedule') {
      if (!scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) throw invalid('Giờ hẹn phải ở tương lai.');
      await set('scheduled', { scheduledAt });
    } else await publishRevision(entry, rev);
  }
  await audit(actor, `entry.${action}`, id, { revisionId, from: rev.status });
}

export async function publishRevision(entry: typeof entries.$inferSelect, rev: typeof revisions.$inferSelect) {
  const hard = guardContent(entry.kind, rev.data).filter((i) => i.hard);
  if (hard.length) throw invalid(`Không xuất bản được: ${hard.map((i) => i.message).join(' ')}`);
  await db.transaction(async (tx) => {
    if (entry.publishedRevisionId && entry.publishedRevisionId !== rev.id) await tx.update(revisions).set({ status: 'approved' }).where(eq(revisions.id, entry.publishedRevisionId));
    await tx.update(revisions).set({ status: 'published', scheduledAt: null }).where(eq(revisions.id, rev.id));
    await tx.update(entries).set({ publishedRevisionId: rev.id, publishedAt: entry.publishedAt ?? new Date(), updatedAt: new Date(), searchText: normalize(flatten(rev.data)) }).where(eq(entries.id, entry.id));
  });
}

/** Tiến trình nền: kiểm tra lại rồi mới xuất bản bài đã hẹn giờ. */
export async function publishDue(now = new Date()) {
  const due = await db.select().from(revisions).where(and(eq(revisions.status, 'scheduled'), sql`${revisions.scheduledAt} <= ${now.toISOString()}`));
  let published = 0;
  for (const rev of due) {
    const [entry] = await db.select().from(entries).where(eq(entries.id, rev.entryId));
    if (!entry || entry.archived || entry.latestRevisionId !== rev.id || !rev.approvedAt) { await db.update(revisions).set({ status: 'hold' }).where(eq(revisions.id, rev.id)); continue; }
    try { await publishRevision(entry, rev); published++; await audit('system', 'entry.publish_scheduled', entry.id, { revisionId: rev.id }); }
    catch (e) { await db.update(revisions).set({ status: 'hold', note: (e as Error).message }).where(eq(revisions.id, rev.id)); }
  }
  return published;
}

export async function setArchived(actor: Actor, id: string, archived: boolean) {
  requirePermission(actor, 'entry.publish');
  await db.update(entries).set({ archived, updatedAt: new Date() }).where(eq(entries.id, id));
  await audit(actor, archived ? 'entry.archive' : 'entry.restore', id);
}

export async function addRedirect(actor: Actor, fromPath: string, toPath: string) {
  requirePermission(actor, 'seo.approve');
  if (![fromPath, toPath].every((p) => /^\/(?!\/)[a-z0-9\-/]*$/.test(p))) throw invalid('Đường dẫn phải là đường dẫn nội bộ, chữ thường không dấu.');
  const map = new Map((await db.select().from(redirects)).map((r) => [r.fromPath, r.toPath]));
  map.set(fromPath, toPath);
  const seen = new Set<string>([fromPath]);
  for (let p: string | undefined = toPath; p; p = map.get(p)) {
    if (seen.has(p)) throw conflict('Chuyển hướng tạo thành vòng lặp.');
    seen.add(p);
  }
  await db.insert(redirects).values({ fromPath, toPath }).onConflictDoUpdate({ target: redirects.fromPath, set: { toPath } });
  await audit(actor, 'redirect.save', fromPath, { toPath });
}
export async function findRedirect(path: string) {
  const [r] = await db.select().from(redirects).where(eq(redirects.fromPath, path));
  return r ?? null;
}
