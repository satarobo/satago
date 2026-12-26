import { randomInt } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { contentPlan, entries, settings } from '@/db/schema';
import { audit } from '../audit';
import { sha256 } from '../crypto';
import { AppError } from '../errors';
import { providerConfig } from '../keys';
import { getSetting, setSetting, siteUrl } from '../settings';
import { learn, rollbackLessons } from '../growth/learn';
import { rankReport } from '../growth/optimize';
import { buildReport, todo } from '../growth/report';
import { addCompetitor, competitorList, latestSpy } from '../growth/spy';
import { approvePlan, liveDeps, rejectPlan, todayPlan, WRITER } from '../growth/writer';

export type Api = (method: string, body: Record<string, unknown>) => Promise<any>;
export function telegramApi(token = providerConfig().telegramBotToken): Api | null {
  if (!token) return null;
  return async (method, body) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45_000) })
      // Không để địa chỉ có token lọt vào nhật ký lỗi.
      .catch(() => { throw new Error(`Telegram ${method}: lỗi mạng`); });
    const json = await res.json();
    if (!json.ok) throw new Error(`Telegram ${method}: ${json.description}`);
    return json.result;
  };
}

/** Mã ghép đôi dùng một lần, hết hạn sau 15 phút. */
export async function newPairCode(now = Date.now()) {
  const code = String(randomInt(100_000, 1_000_000));
  await setSetting('telegram_pair', { code, expires: now + 15 * 60_000, tries: 0 });
  return code;
}
export const pairedChat = () => getSetting<number>('telegram_chat', 0);

export async function send(api: Api | null, text: string, extra: Record<string, unknown> = {}) {
  const chat = await pairedChat();
  if (!api || !chat) return false;
  try { await api('sendMessage', { chat_id: chat, text: text.slice(0, 4000), link_preview_options: { is_disabled: true }, ...extra }); return true; }
  catch (e) { console.error((e as Error).message); return false; }
}

const HELP = `Lệnh:
/baocao – báo cáo ngay
/vieclam – bài hôm nay và việc nên làm
/trangthai – agent đang chạy hay dừng
/tukhoa – thứ hạng từ khóa
/doithu [tên miền] – xem hoặc thêm đối thủ
/tamdung, /tieptuc – dừng hoặc chạy lại
/tuduyet bat|tat – tự đăng hay chờ anh/chị duyệt
/gio 07:00 21:00 – đổi giờ báo cáo
/hoc, /hoantac – rút bài học, hoặc quay lại bản trước`;

async function planMessage(api: Api) {
  const plan = await todayPlan();
  await send(api, plan.length ? plan.map((p, i) => `${i + 1}. ${p.slot} [${p.status}] ${p.score ?? '–'}/100 ${p.title ?? p.keyword}`).join('\n') : 'Hôm nay chưa lên bài nào.');
  for (const p of plan.filter((x) => x.status === 'review' && x.entryId)) {
    const [e] = await db.select().from(entries).where(eq(entries.id, p.entryId!));
    await send(api, `Chờ duyệt: ${p.title}\n${siteUrl()}/admin/content/${p.entryId}`, { reply_markup: { inline_keyboard: [[
      // Gắn với đúng bản đang xem: bài bị sửa sau đó thì nút này hết hiệu lực.
      { text: 'Duyệt đăng', callback_data: `ok:${p.id}:${e.latestRevisionId!.slice(0, 8)}` }, { text: 'Bỏ', callback_data: `no:${p.id}` },
    ]] } });
  }
  const list = await todo();
  if (list.length) await send(api, `Việc nên làm:\n${list.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
}

async function command(api: Api, text: string): Promise<string | void> {
  const [cmd, ...args] = text.trim().split(/\s+/);
  switch (cmd.split('@')[0]) {
    case '/baocao': return buildReport();
    case '/vieclam': return planMessage(api);
    case '/trangthai': {
      const beat = await getSetting<number>('worker_heartbeat', 0);
      return `Agent: ${process.env.GROWTH === 'off' ? 'tắt trên máy chủ' : (await getSetting('growth_paused', false)) ? 'ĐANG DỪNG' : 'đang chạy'}\nTự đăng: ${(await getSetting('autopilot', false)) ? 'bật' : 'tắt'}\nNhịp gần nhất: ${beat ? `${Math.round((Date.now() - beat) / 1000)} giây trước` : 'chưa có'}`;
    }
    case '/tukhoa': {
      const r = await rankReport();
      return r.length ? r.slice(0, 15).map((x) => `${x.position.toFixed(1)} · ${x.query} (${x.clicks} nhấp/${x.impressions} hiển thị)`).join('\n') : 'Chưa có dữ liệu thứ hạng: cần nối Search Console hoặc nhập CSV ở SEO Center.';
    }
    case '/doithu': {
      if (args[0]) { const d = await addCompetitor(WRITER, args[0]); return d ? `Đã thêm ${d}.` : 'Tên miền chưa đúng.'; }
      const list = await competitorList(), spy = await latestSpy();
      return `Đối thủ: ${list.map((c) => `${c.domain} (${c.pages} trang)`).join(', ') || 'chưa có'}\n\n${spy.suggestions.map((s) => `[${s.kind}] ${s.text}`).join('\n')}`;
    }
    case '/tamdung': await setSetting('growth_paused', true); await audit(WRITER, 'growth.pause', 'telegram'); return 'Đã dừng. Bài đã hẹn giờ vẫn đăng. Gõ /tieptuc để chạy lại.';
    case '/tieptuc': await setSetting('growth_paused', false); await audit(WRITER, 'growth.resume', 'telegram'); return 'Đã chạy lại.';
    case '/tuduyet': {
      if (!['bat', 'tat'].includes(args[0])) return 'Gõ /tuduyet bat hoặc /tuduyet tat.';
      await setSetting('autopilot', args[0] === 'bat'); await audit(WRITER, 'growth.autopilot', args[0]); return `Tự đăng: ${args[0] === 'bat' ? 'bật' : 'tắt'}.`;
    }
    case '/gio': {
      if (!args.length || !args.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return 'Ví dụ: /gio 07:00 21:00';
      await setSetting('report_times', args.slice(0, 4)); return `Giờ báo cáo: ${args.slice(0, 4).join(', ')}.`;
    }
    case '/hoc': { const l = await learn(liveDeps.ask, true); return l ? `Bản ${l.version}:\n${l.lessons.join('\n')}` : 'Chưa đủ bài để rút bài học.'; }
    case '/hoantac': return (await rollbackLessons(WRITER)) ? 'Đã quay lại bộ bài học trước.' : 'Không còn bản trước.';
    default: return HELP;
  }
}

/** Xử lý một cập nhật. Chỉ cuộc trò chuyện đã ghép đôi mới được ra lệnh. */
export async function handle(api: Api, update: any, now = Date.now()) {
  const cb = update.callback_query, msg = cb?.message ?? update.message;
  const chat = msg?.chat?.id as number | undefined;
  if (!chat || msg.chat.type !== 'private') return;
  const paired = await pairedChat();
  const text = String(cb ? '' : (msg.text ?? ''));
  if (text.startsWith('/ghep')) {
    const pair = await getSetting<{ code: string; expires: number; tries: number } | null>('telegram_pair', null);
    if (!pair || pair.expires < now || pair.tries >= 5) return;
    if (text.split(/\s+/)[1] !== pair.code) { await setSetting('telegram_pair', { ...pair, tries: pair.tries + 1 }); return; }
    await setSetting('telegram_chat', chat);
    await setSetting('telegram_pair', { code: '', expires: 0, tries: 0 });
    await audit(WRITER, 'telegram.pair', 'ok');
    await send(api, `Đã ghép đôi.\n${HELP}`);
    return;
  }
  if (chat !== paired) return;
  try {
    if (cb) {
      const [verb, planId, rev] = String(cb.data).split(':');
      const [plan] = await db.select().from(contentPlan).where(eq(contentPlan.id, planId));
      let answer = 'Bài này đã được xử lý.';
      if (plan?.status === 'review' && verb === 'no') { await rejectPlan(WRITER, planId); answer = 'Đã bỏ.'; }
      else if (plan?.status === 'review' && verb === 'ok') {
        const [e] = await db.select().from(entries).where(eq(entries.id, plan.entryId!));
        if (!e.latestRevisionId!.startsWith(rev)) answer = 'Bài đã được sửa sau khi gửi. Gõ /vieclam để xem bản mới.';
        else answer = (await approvePlan(WRITER, planId))?.status === 'published' ? 'Đã đăng.' : 'Đã duyệt, sẽ đăng đúng khung giờ.';
      }
      await api('answerCallbackQuery', { callback_query_id: cb.id, text: answer });
      await send(api, answer);
    } else if (text.startsWith('/')) {
      const reply = await command(api, text);
      if (reply) await send(api, reply);
    }
  } catch (e) {
    console.error((e as Error).message);
    await send(api, e instanceof AppError ? e.message : 'Lệnh chưa thực hiện được.');
  }
}

/** Đăng ký địa chỉ nhận lệnh với Telegram; chỉ gọi lại khi địa chỉ, bot hoặc mã bí mật đổi. */
export async function ensureWebhook(api: Api | null, secret = process.env.CRON_SECRET, token = providerConfig().telegramBotToken) {
  if (!api || !secret) return false;
  const url = `${siteUrl()}/api/telegram`, mark = sha256(`${url}|${secret}|${token}`);
  if ((await getSetting('telegram_webhook', '')) === mark) return false;
  await api('setWebhook', { url, secret_token: secret, allowed_updates: ['message', 'callback_query'], max_connections: 5 });
  await setSetting('telegram_webhook', mark);
  return true;
}

/** Nhận lệnh do Telegram gọi tới (khi không có tiến trình nền). Mỗi cập nhật chỉ chạy một lần, kể cả khi Telegram gửi lại. */
export async function receive(api: Api, update: any) {
  if (!Number.isSafeInteger(update?.update_id)) return;
  const next = update.update_id + 1;
  const claimed = await db.insert(settings).values({ key: 'telegram_offset', value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next }, setWhere: sql`(${settings.value})::text::bigint < ${next}` }).returning({ key: settings.key });
  if (claimed.length) await handle(api, update);
}

export async function poll(api: Api) {
  const offset = await getSetting<number>('telegram_offset', 0);
  for (const u of await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] })) {
    // Ghi mốc trước khi xử lý để khởi động lại không chạy lại lệnh.
    await setSetting('telegram_offset', u.update_id + 1);
    await handle(api, u);
  }
}
