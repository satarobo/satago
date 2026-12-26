import { after } from 'next/server';
import { readJson } from '@/lib/http';
import { secretMatches } from '@/lib/secret';
import { receive, telegramApi } from '@/lib/telegram/bot';

export const maxDuration = 300;

/** Telegram gọi tới khi có tin nhắn. Bật bằng scripts/telegram-webhook.ts. */
export async function POST(req: Request) {
  if (!secretMatches(req.headers.get('x-telegram-bot-api-secret-token'), process.env.CRON_SECRET)) return new Response('Không có quyền', { status: 401 });
  const api = telegramApi();
  if (!api) return new Response(null, { status: 503 });
  const update = await readJson(req, 100_000);
  after(async () => { try { await receive(api, update); } catch (e) { console.error('Lỗi Telegram:', (e as Error).message); } });
  return new Response(null, { status: 200 });
}
