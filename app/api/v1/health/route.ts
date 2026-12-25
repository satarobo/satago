import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { ok } from '@/lib/http';

export const dynamic = 'force-dynamic';
export async function GET() {
  try { await db.execute(sql`select 1`); return ok({ web: 'ok', database: 'ok' }); }
  catch { return ok({ web: 'ok', database: 'down' }, 503); }
}
