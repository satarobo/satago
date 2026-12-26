import { desc, eq } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_UPLOAD_BYTES } from '@/config/business';
import { db } from '@/db/client';
import { assetFiles, assets } from '@/db/schema';
import { audit } from './audit';
import { invalid } from './errors';
import { dataDir } from './keys';
import { requirePermission, type Actor } from './rbac';

/** Ảnh tải lên trước khi chuyển vào cơ sở dữ liệu vẫn nằm ở đây. */
const dir = () => join(dataDir(), 'uploads');
/** Nhận dạng theo byte đầu tệp, không tin phần mở rộng. SVG bị từ chối vì có thể chứa mã. */
export function sniff(b: Buffer): string | null {
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
export async function saveAsset(actor: Actor, file: File, meta: { alt: string; rightsStatus: string; licenseNote: string }) {
  requirePermission(actor, 'asset.edit');
  if (!meta.alt.trim()) throw invalid('Cần mô tả ảnh (alt).', { alt: 'Bắt buộc' });
  if (!['owned', 'licensed'].includes(meta.rightsStatus)) throw invalid('Chỉ nhận ảnh đã có quyền sử dụng.', { rightsStatus: 'Chọn quyền sử dụng' });
  if (!file?.size || file.size > MAX_UPLOAD_BYTES) throw invalid('Ảnh trống hoặc quá 3 MB.', { file: 'Kiểm tra tệp' });
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime) throw invalid('Chỉ nhận PNG, JPEG hoặc WebP.', { file: 'Sai định dạng' });
  const row = await db.transaction(async (tx) => {
    const [saved] = await tx.insert(assets).values({ fileName: file.name.slice(0, 120), mime, size: file.size, alt: meta.alt.trim().slice(0, 200), rightsStatus: meta.rightsStatus, licenseNote: meta.licenseNote.slice(0, 300), uploadedBy: actor.id }).returning();
    await tx.insert(assetFiles).values({ assetId: saved.id, base64: bytes.toString('base64') });
    return saved;
  });
  await audit(actor, 'asset.upload', row.id);
  return row;
}
export async function readAsset(id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await db.select().from(assets).where(eq(assets.id, id));
  if (!row) return null;
  const [stored] = await db.select().from(assetFiles).where(eq(assetFiles.assetId, id));
  if (stored) return { mime: row.mime, bytes: Buffer.from(stored.base64, 'base64') };
  try { return { mime: row.mime, bytes: await readFile(join(dir(), row.id)) }; } catch { return null; }
}
export const listAssets = () => db.select().from(assets).orderBy(desc(assets.createdAt)).limit(100);
