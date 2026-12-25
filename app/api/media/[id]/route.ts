import { readAsset } from '@/lib/assets';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const asset = await readAsset((await params).id);
  if (!asset) return new Response('Không tìm thấy', { status: 404 });
  return new Response(new Uint8Array(asset.bytes), { headers: { 'content-type': asset.mime, 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' } });
}
