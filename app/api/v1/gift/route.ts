import { after } from 'next/server';
import { LEAD_LIMITS } from '@/config/business';
import { rateLimit } from '@/lib/guard';
import { clientIp, fail, ok, readJson } from '@/lib/http';
import { createGiftLead } from '@/lib/leads';
import { alertAfterLead } from '@/lib/telegram/leads';

export async function POST(req: Request) {
  try {
    await rateLimit(`lead:${clientIp(req)}`, Number(process.env.LEAD_RATE_LIMIT ?? LEAD_LIMITS.perWindow), LEAD_LIMITS.windowMinutes * 60_000);
    await rateLimit('lead:all', Number(process.env.LEAD_RATE_LIMIT ?? LEAD_LIMITS.perWindow) * 8, LEAD_LIMITS.windowMinutes * 60_000);
    await createGiftLead(await readJson(req));
    after(alertAfterLead);
    // Trả lời như nhau dù email đã có, để không lộ ai đã đăng ký.
    return ok({ download: '/qua-tang/cam-nang-du-lich-trai-nghiem-gia-dinh.pdf' }, 201);
  } catch (e) { return fail(e); }
}
