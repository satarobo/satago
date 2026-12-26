import { and, asc, eq, gte, ne, notExists } from 'drizzle-orm';
import { CONTACT_ROLES, GRADE_BANDS, REGIONS } from '@/config/business';
import { db } from '@/db/client';
import { leadActivities, leads } from '@/db/schema';
import { siteUrl } from '../settings';
import { pairedChat, send, type Api } from './bot';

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

/** Báo từng khách mới đúng một lần. Gửi lỗi thì giữ lại, lượt sau gửi tiếp. */
export async function notifyNewLeads(api: Api | null, now = new Date()) {
  if (!api || !(await pairedChat())) return 0;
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
