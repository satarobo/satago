import { and, asc, eq, gte, ne, notExists, sql } from 'drizzle-orm';
import { CONTACT_ROLES, GRADE_BANDS, REGIONS } from '@/config/business';
import { db } from '@/db/client';
import { leadActivities, leads } from '@/db/schema';
import { siteUrl } from '../settings';
import { pairedChat, send, telegramApi, type Api } from './bot';

type Lead = typeof leads.$inferSelect;
const label = (map: Record<string, string>, key: string | null) => (key ? (map[key] ?? (key === 'other' ? 'Khác' : key)) : '');

/** Telegram là bên thứ ba: không gửi tên, số điện thoại, email hay ô nhu cầu khách tự gõ. Xem đủ trong CRM. */
export function leadMessage(l: Lead) {
  const gift = l.idempotencyKey.startsWith('qua:');
  return [
    gift ? '🎁 Có người nhận quà tặng' : '🔔 Khách mới cần tư vấn', '',
    `Mã: ${l.ref}`,
    !gift && `Vai trò: ${label(CONTACT_ROLES, l.role)}`,
    l.region && `Khu vực: ${label(REGIONS, l.region)}`,
    l.gradeBand && `Khối lớp: ${label(GRADE_BANDS, l.gradeBand)}`,
    l.groupSize && `Số người: ${l.groupSize}`,
    l.preferredChannel && `Muốn liên hệ qua: ${label({ phone: 'Điện thoại', email: 'Email', zalo: 'Zalo' }, l.preferredChannel)}`,
    '', `Xem và liên hệ: ${siteUrl()}/admin/crm/${l.id}`,
  ].filter((x) => x !== false && x !== null).join('\n');
}

/** Báo từng khách mới đúng một lần. Gửi lỗi thì giữ lại, lượt sau gửi tiếp. Khoá để hai lượt chạy cùng lúc không báo trùng. */
export async function notifyNewLeads(api: Api | null, now = new Date()) {
  if (!api || !(await pairedChat())) return 0;
  // Không đứng chờ khoá trong giao dịch: nhiều khách cùng lúc sẽ chiếm hết kết nối. Thử lại vài lần, sót thì lịch 15 phút gửi bù.
  for (let i = 0; i < 5; i++) {
    const sent = await db.transaction(async (tx) => {
      const [row] = await tx.execute(sql`select pg_try_advisory_xact_lock(720251) as ok`) as unknown as { ok: boolean }[];
      return row.ok ? notifyLocked(api, now) : null;
    });
    if (sent !== null) return sent;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return 0;
}
/** Chạy sau khi đã trả lời khách; lỗi báo tin không được ảnh hưởng tới khách. */
export async function alertAfterLead() {
  if (process.env.TELEGRAM !== 'on') return;
  try { await notifyNewLeads(telegramApi()); } catch (e) { console.error('Lỗi báo khách mới:', (e as Error).message); }
}
async function notifyLocked(api: Api, now: Date) {
  const rows = await db.select().from(leads).where(and(
    eq(leads.origin, 'real'), eq(leads.status, 'NEW'), ne(leads.bodyHash, ''), gte(leads.createdAt, new Date(now.getTime() - 7 * 86400_000)),
    // bodyHash rỗng = khách đã yêu cầu xoá dữ liệu.
    notExists(db.select({ id: leadActivities.id }).from(leadActivities).where(and(eq(leadActivities.leadId, leads.id), eq(leadActivities.type, 'telegram')))),
  )).orderBy(asc(leads.createdAt)).limit(10);
  let sent = 0;
  for (const l of rows) {
    if (!(await send(api, leadMessage(l)))) break;
    await db.insert(leadActivities).values({ leadId: l.id, type: 'telegram', note: 'Đã báo khách mới qua Telegram' });
    sent++;
  }
  return sent;
}
