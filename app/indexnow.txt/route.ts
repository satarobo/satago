import { indexNowKey } from '@/lib/growth/indexing';

export const dynamic = 'force-dynamic';
export async function GET() { return new Response(await indexNowKey(), { headers: { 'content-type': 'text/plain' } }); }
