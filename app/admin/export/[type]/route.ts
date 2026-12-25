import { db } from '@/db/client';
import { keywords } from '@/db/schema';
import { AppError } from '@/lib/errors';
import { exportLeads, privacyAction } from '@/lib/leads';
import { requirePermission } from '@/lib/rbac';
import { getActor } from '@/lib/session';
import { csvCell } from '@/lib/text';

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const actor = await getActor();
  if (!actor) return new Response('Cần đăng nhập', { status: 401 });
  const { type } = await params;
  try {
    let csv: string;
    if (type === 'lead') {
      const id = new URL(req.url).searchParams.get('id') ?? '';
      if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Không tìm thấy', { status: 404 });
      return Response.json(await privacyAction(actor, id, 'access'), { headers: { 'content-disposition': 'attachment; filename="du-lieu-khach.json"', 'cache-control': 'no-store' } });
    }
    if (type === 'leads') csv = await exportLeads(actor);
    else if (type === 'keywords') {
      requirePermission(actor, 'seo.read');
      const rows = await db.select().from(keywords).orderBy(keywords.priority, keywords.term);
      csv = '\uFEFF' + [['keyword', 'intent', 'group', 'channel_id', 'target_url', 'priority', 'volume', 'status'], ...rows.map((k) => [k.term, k.intent, k.group, k.channel, k.targetUrl, k.priority, k.volume ?? '', k.status])].map((r) => r.map(csvCell).join(',')).join('\n');
    } else return new Response('Không tìm thấy', { status: 404 });
    return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="satago-${type}.csv"`, 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof AppError) return new Response(e.message, { status: e.status });
    throw e;
  }
}
