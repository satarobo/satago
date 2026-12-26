import { recordEvent } from '@/lib/events';
import { rateLimit } from '@/lib/guard';
import { clientIp, fail, ok, readJson } from '@/lib/http';

export async function POST(req: Request) {
  try {
    await rateLimit(`event:${clientIp(req)}`, 300, 60_000);
    await rateLimit('event:all', 3000, 60_000);
    await recordEvent(await readJson(req, 2000));
    return ok({ accepted: true }, 202);
  } catch (e) { return fail(e); }
}
