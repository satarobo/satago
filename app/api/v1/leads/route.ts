import { after } from 'next/server';
import { LEAD_LIMITS } from '@/config/business';
import { rateLimit } from '@/lib/guard';
import { clientIp, fail, ok, readJson } from '@/lib/http';
import { createLead } from '@/lib/leads';
import { alertAfterLead } from '@/lib/telegram/leads';

export async function POST(req: Request) {
  try {
    await rateLimit(`lead:${clientIp(req)}`, Number(process.env.LEAD_RATE_LIMIT ?? LEAD_LIMITS.perWindow), LEAD_LIMITS.windowMinutes * 60_000);
    await rateLimit('lead:all', Number(process.env.LEAD_RATE_LIMIT ?? LEAD_LIMITS.perWindow) * 8, LEAD_LIMITS.windowMinutes * 60_000);
    const { lead_ref, replay } = await createLead(await readJson(req), req.headers.get('idempotency-key') ?? '');
    after(alertAfterLead);
    return ok({ lead_ref, message: 'SataGo đã nhận yêu cầu và sẽ liên hệ lại.' }, replay ? 200 : 201);
  } catch (e) { return fail(e); }
}
