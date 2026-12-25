import { and, desc, eq, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { CHANNELS, CONTACT_ROLES, GRADE_BANDS, LEAD_LIMITS, PIPELINE, REGIONS } from '@/config/business';
import { db } from '@/db/client';
import { consentEvents, events, leadActivities, leads, privacyRequests, users } from '@/db/schema';
import { audit } from './audit';
import { decrypt, encrypt, hmac, maskContact } from './crypto';
import { conflict, forbidden, invalid, isUniqueViolation, notFound } from './errors';
import { can, requirePermission, type Actor } from './rbac';
import { csvCell } from './text';

const opt = z.string().trim().max(120).optional().transform((v) => v || undefined);
const touch = z.record(z.string().max(30), z.string().max(120)).optional();
export const leadInput = z.object({
  role: z.enum(Object.keys(CONTACT_ROLES) as [string, ...string[]], 'Chọn vai trò của bạn'),
  name: z.string('Nhập họ tên').trim().min(2, 'Nhập ít nhất 2 ký tự').max(80),
  email: z.union([z.literal(''), z.email('Email chưa đúng định dạng')]).optional(),
  phone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9 .]{9,15}$/, 'Số điện thoại chưa đúng')]).optional(),
  preferredChannel: z.enum(['phone', 'email', 'zalo', '']).optional(),
  organization: opt, region: z.enum([...Object.keys(REGIONS), 'other', ''] as unknown as [string, ...string[]]).optional(),
  gradeBand: z.enum([...Object.keys(GRADE_BANDS), ''] as unknown as [string, ...string[]]).optional(),
  groupSize: z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), z.number('Nhập số').int('Nhập số nguyên').positive('Số người phải lớn hơn 0').max(100000).optional()),
  desiredTime: opt,
  need: z.string('Mô tả nhu cầu').trim().min(5, 'Mô tả ngắn nhu cầu (ít nhất 5 ký tự)').max(1000, 'Tối đa 1000 ký tự'),
  consent: z.literal(true, 'Cần đồng ý để SataGo liên hệ tư vấn'),
  marketing: z.boolean().default(false),
  policyVersion: z.string().max(40),
  program: opt, destination: opt, website: z.string().optional(), firstTouch: touch, lastTouch: touch,
}).refine((v) => v.email || v.phone, { message: 'Nhập email hoặc số điện thoại', path: ['phone'] });

export async function createLead(raw: unknown, idempotencyKey: string, origin = 'real'): Promise<{ lead_ref: string; replay: boolean }> {
  if (!/^[\w-]{8,80}$/.test(idempotencyKey)) throw invalid('Thiếu khoá chống gửi trùng.');
  const parsed = leadInput.safeParse(raw);
  if (!parsed.success) throw invalid('Vui lòng kiểm tra lại thông tin.', Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const v = parsed.data;
  if (v.website) return { lead_ref: 'SG-000000', replay: false }; // bẫy bot: trả lời như thường, không lưu
  const bodyHash = hmac(JSON.stringify({ ...v, firstTouch: undefined, lastTouch: undefined }));
  const replay = async () => {
    const [old] = await db.select().from(leads).where(eq(leads.idempotencyKey, idempotencyKey));
    if (!old) return null;
    if (old.bodyHash !== bodyHash) throw conflict('Yêu cầu này đã gửi với nội dung khác. Tải lại trang để gửi mới.');
    return { lead_ref: old.ref, replay: true };
  };
  // Nguồn truy cập do khách gửi lên: chỉ nhận kênh trong danh sách và đường dẫn hợp lệ.
  for (const t of [v.firstTouch, v.lastTouch]) {
    if (!t) continue;
    if (!(CHANNELS as readonly string[]).includes(t.channel)) t.channel = 'unknown';
    if (!/^\/[\w\-./]*$/.test(t.landing ?? '')) t.landing = '/tu-van';
  }
  const existing = await replay();
  if (existing) return existing;
  const ref = `SG-${randomBytes(4).toString('hex').toUpperCase()}`;
  const contact = (v.email || v.phone!.replace(/[ .]/g, '')).toLowerCase();
  try {
    await db.transaction(async (tx) => {
      const [lead] = await tx.insert(leads).values({
        ref, role: v.role, name: v.name, organization: v.organization, emailEnc: v.email ? encrypt(v.email) : null, phoneEnc: v.phone ? encrypt(v.phone) : null,
        contactHash: hmac(contact), preferredChannel: v.preferredChannel || null, region: v.region || null, gradeBand: v.gradeBand || null, groupSize: v.groupSize,
        desiredTime: v.desiredTime, need: v.need, programSlug: v.program, destinationSlug: v.destination, firstTouch: v.firstTouch, lastTouch: v.lastTouch,
        idempotencyKey, bodyHash, origin,
      }).returning();
      await tx.insert(consentEvents).values([
        { leadId: lead.id, kind: 'service', granted: true, policyVersion: v.policyVersion },
        { leadId: lead.id, kind: 'marketing', granted: v.marketing, policyVersion: v.policyVersion },
      ]);
      await tx.insert(leadActivities).values({ leadId: lead.id, type: 'created', note: 'Gửi từ biểu mẫu trên website' });
      await tx.insert(events).values({ name: 'lead_submit_success', path: v.lastTouch?.landing ?? '/tu-van', channel: v.lastTouch?.channel ?? 'unknown', dedupeKey: `lead:${ref}`, origin, props: { role: v.role, ...(v.program ? { program: v.program } : {}) } });
    });
  } catch (e) {
    if (isUniqueViolation(e)) { const again = await replay(); if (again) return again; }
    throw e;
  }
  await audit('public', 'lead.create', ref);
  return { lead_ref: ref, replay: false };
}

function scope(actor: Actor) {
  if (can(actor, 'crm.read_all')) return undefined;
  requirePermission(actor, 'crm.read_assigned');
  return eq(leads.assigneeId, actor.id!);
}

export async function listLeads(actor: Actor, filter: { status?: string; origin?: string } = {}) {
  const where = [scope(actor), filter.status ? eq(leads.status, filter.status) : undefined, filter.origin ? eq(leads.origin, filter.origin) : undefined].filter(Boolean);
  const rows = await db.select().from(leads).where(where.length ? and(...(where as any[])) : undefined).orderBy(desc(leads.createdAt)).limit(200);
  return rows.map((l) => ({
    id: l.id, ref: l.ref, role: l.role, name: l.name, organization: l.organization, status: l.status, origin: l.origin, createdAt: l.createdAt, assigneeId: l.assigneeId,
    contact: maskContact(l.phoneEnc ? decrypt(l.phoneEnc) : l.emailEnc ? decrypt(l.emailEnc) : null),
  }));
}

export async function getLead(actor: Actor, id: string) {
  const [lead] = await db.select().from(leads).where(eq(leads.id, id));
  if (!lead) throw notFound();
  if (!can(actor, 'crm.read_all') && !(can(actor, 'crm.read_assigned') && lead.assigneeId === actor.id)) {
    await audit(actor, 'lead.denied', id);
    throw forbidden();
  }
  const [activities, consents, requests] = await Promise.all([
    db.select().from(leadActivities).where(eq(leadActivities.leadId, id)).orderBy(desc(leadActivities.createdAt)),
    db.select().from(consentEvents).where(eq(consentEvents.leadId, id)).orderBy(desc(consentEvents.createdAt)),
    db.select().from(privacyRequests).where(eq(privacyRequests.leadId, id)).orderBy(desc(privacyRequests.createdAt)),
  ]);
  await audit(actor, 'lead.view', id);
  return { ...lead, email: lead.emailEnc ? decrypt(lead.emailEnc) : null, phone: lead.phoneEnc ? decrypt(lead.phoneEnc) : null, activities, consents, requests };
}

export async function updateLead(actor: Actor, id: string, change: { status?: string; reason?: string; note?: string; assigneeId?: string | null }) {
  const lead = await getLead(actor, id);
  if (change.assigneeId !== undefined && change.assigneeId !== lead.assigneeId) {
    requirePermission(actor, 'crm.assign');
    if (change.assigneeId) {
      const [u] = await db.select().from(users).where(eq(users.id, change.assigneeId));
      if (!u || !['sales', 'crm_manager'].includes(u.role)) throw invalid('Người nhận phải là tư vấn viên.');
    }
    await db.update(leads).set({ assigneeId: change.assigneeId }).where(eq(leads.id, id));
    await db.insert(leadActivities).values({ leadId: id, actorId: actor.id, type: 'assigned', note: change.assigneeId ? 'Đã phân công' : 'Bỏ phân công' });
  }
  if (change.status && change.status !== lead.status) {
    requirePermission(actor, 'crm.update');
    if (!(change.status in PIPELINE)) throw invalid('Trạng thái không hợp lệ.');
    if (['CLOSED_LOST', 'INVALID'].includes(change.status) && !change.reason?.trim()) throw invalid('Cần nêu lý do.', { reason: 'Bắt buộc' });
    await db.update(leads).set({ status: change.status, lostReason: change.reason?.trim() || null }).where(eq(leads.id, id));
    await db.insert(leadActivities).values({ leadId: id, actorId: actor.id, type: 'status', note: `${lead.status} → ${change.status}${change.reason ? `: ${change.reason}` : ''}` });
    if (change.status === 'QUALIFIED') await db.insert(events).values({ name: 'lead_qualified', path: '/admin/crm', dedupeKey: `qualified:${lead.ref}`, origin: lead.origin, channel: lead.lastTouch?.channel ?? 'unknown' }).onConflictDoNothing();
  }
  if (change.note?.trim()) {
    requirePermission(actor, 'crm.update');
    await db.insert(leadActivities).values({ leadId: id, actorId: actor.id, type: 'note', note: change.note.trim().slice(0, 1000) });
  }
  await audit(actor, 'lead.update', id, { status: change.status, assigned: change.assigneeId !== undefined });
}

export type Correction = { name?: string; organization?: string; email?: string; phone?: string };
export async function privacyAction(actor: Actor, id: string, type: 'access' | 'correct' | 'delete' | 'withdraw_marketing', change: Correction = {}) {
  requirePermission(actor, 'privacy.manage');
  const lead = await getLead(actor, id);
  if (type === 'correct') {
    const set: Partial<typeof leads.$inferInsert> = {};
    if (change.name?.trim()) set.name = change.name.trim().slice(0, 120);
    if (change.organization?.trim()) set.organization = change.organization.trim().slice(0, 160);
    const email = change.email?.trim(), phone = change.phone?.replace(/[ .]/g, '');
    if (email) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('Email không hợp lệ.'); set.emailEnc = encrypt(email); }
    if (phone) { if (!/^\+?\d{8,15}$/.test(phone)) throw invalid('Số điện thoại không hợp lệ.'); set.phoneEnc = encrypt(phone); }
    if (!Object.keys(set).length) throw invalid('Nhập ít nhất một thông tin cần sửa.');
    if (email || phone) set.contactHash = hmac((email || lead.email || phone || lead.phone!).toLowerCase());
    await db.update(leads).set(set).where(eq(leads.id, id));
  }
  await db.insert(privacyRequests).values({ leadId: id, type, status: 'done', closedAt: new Date() });
  if (type === 'withdraw_marketing') await db.insert(consentEvents).values({ leadId: id, kind: 'marketing', granted: false, policyVersion: lead.consents[0]?.policyVersion ?? LEAD_LIMITS.policyVersion });
  if (type === 'delete') {
    await db.update(leads).set({ name: '[đã xoá theo yêu cầu]', organization: null, emailEnc: null, phoneEnc: null, contactHash: `deleted:${id}`, need: '[đã xoá]', desiredTime: null, lostReason: null, firstTouch: null, lastTouch: null, bodyHash: '' }).where(eq(leads.id, id));
    await db.delete(leadActivities).where(eq(leadActivities.leadId, id));
  }
  await audit(actor, `privacy.${type}`, id);
  if (type !== 'access') return null;
  // Ghi chú và lịch sử xử lý nội bộ (activities) không nằm trong bản xuất.
  const { ref, role, name, organization, email, phone, preferredChannel, region, gradeBand, groupSize, desiredTime, need, programSlug, destinationSlug, firstTouch, lastTouch, status, createdAt, consents } = lead;
  return { ref, role, name, organization, email, phone, preferredChannel, region, gradeBand, groupSize, desiredTime, need, programSlug, destinationSlug, firstTouch, lastTouch, status, createdAt, consents: consents.map((c) => ({ kind: c.kind, granted: c.granted, policyVersion: c.policyVersion, at: c.createdAt })) };
}

export async function exportLeads(actor: Actor) {
  requirePermission(actor, 'crm.export');
  const rows = await db.select().from(leads).where(sql`${leads.origin} = 'real'`).orderBy(desc(leads.createdAt)).limit(1000);
  await audit(actor, 'lead.export', 'all', { count: rows.length });
  const head = ['Mã', 'Ngày', 'Vai trò', 'Họ tên', 'Tổ chức', 'Email', 'Điện thoại', 'Trạng thái'];
  return '\uFEFF' + [head, ...rows.map((l) => [l.ref, l.createdAt.toISOString(), l.role, l.name, l.organization, l.emailEnc ? decrypt(l.emailEnc) : '', l.phoneEnc ? decrypt(l.phoneEnc) : '', l.status])]
    .map((r) => r.map(csvCell).join(',')).join('\n');
}

const giftInput = z.object({
  name: z.string('Nhập họ tên').trim().min(2, 'Nhập ít nhất 2 ký tự').max(80),
  email: z.email('Email chưa đúng định dạng').max(160),
  consent: z.literal(true, 'Cần đồng ý để SataGo gửi quà và lưu thông tin'),
  marketing: z.boolean().default(false),
  page: z.string().max(160).regex(/^\/[\w\-./]*$/).catch('/kien-thuc'),
  website: z.string().optional(),
});
/** Nhận quà tặng trong bài viết: chỉ lấy tên và email, đưa vào CRM. Gửi lại cùng email thì không tạo bản trùng. */
export async function createGiftLead(raw: unknown): Promise<{ created: boolean }> {
  const parsed = giftInput.safeParse(raw);
  if (!parsed.success) throw invalid('Vui lòng kiểm tra lại thông tin.', Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const v = parsed.data;
  if (v.website) return { created: false };
  const email = v.email.toLowerCase(), key = `qua:${hmac(email)}`;
  return db.transaction(async (tx) => {
    const [lead] = await tx.insert(leads).values({
      ref: `SG-${randomBytes(4).toString('hex').toUpperCase()}`, role: 'parent', name: v.name, emailEnc: encrypt(v.email), contactHash: hmac(email), preferredChannel: 'email',
      need: `Nhận quà tặng “Kỹ năng đi du lịch trải nghiệm cùng gia đình” tại ${v.page}`, idempotencyKey: key, bodyHash: hmac(email),
    }).onConflictDoNothing().returning();
    if (!lead) return { created: false };
    await tx.insert(consentEvents).values([{ leadId: lead.id, kind: 'contact', granted: true, policyVersion: LEAD_LIMITS.policyVersion }, { leadId: lead.id, kind: 'marketing', granted: v.marketing, policyVersion: LEAD_LIMITS.policyVersion }]);
    return { created: true };
  });
}
