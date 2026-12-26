import { pruneRateLimits } from '@/lib/guard';
import { tick } from '@/lib/jobs';
import { secretMatches } from '@/lib/secret';
import { setSetting } from '@/lib/settings';
import { ensureWebhook, telegramApi } from '@/lib/telegram/bot';
import { notifyNewLeads } from '@/lib/telegram/leads';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** Việc nền chạy theo lịch của Vercel (thay worker/index.ts): bài hẹn giờ, hàng đợi, báo khách bị sót. */
export async function GET(req: Request) {
  if (!secretMatches(req.headers.get('authorization')?.replace(/^Bearer /, '') ?? null, process.env.CRON_SECRET)) return new Response('Không có quyền', { status: 401 });
  await setSetting('worker_heartbeat', Date.now());
  const telegram = async () => { const api = telegramApi(); await ensureWebhook(api); await notifyNewLeads(api); };
  const work = [tick(), process.env.TELEGRAM === 'on' && telegram(), pruneRateLimits()];
  const failed = (await Promise.allSettled(work)).filter((r) => r.status === 'rejected');
  for (const f of failed) console.error('Lỗi việc nền:', (f.reason as Error)?.message);
  return Response.json({ ok: !failed.length }, { status: failed.length ? 500 : 200 });
}
