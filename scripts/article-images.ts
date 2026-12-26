/** Vẽ bù ảnh cho bài chưa có ảnh, giữ nguyên trạng thái đăng hoặc giờ hẹn. Chạy: npx tsx scripts/article-images.ts */
import { and, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { entries } from '../db/schema';
import { getForEdit, saveRevision, transition } from '../lib/entries';
import { codexPicture, illustrate } from '../lib/growth/image';
import { WRITER } from '../lib/growth/writer';

const rows = await db.select().from(entries).where(and(eq(entries.kind, 'article'), eq(entries.archived, false)));
for (const row of rows) {
  const { latest, entry } = await getForEdit(WRITER, row.id);
  if (latest.data.imageId) continue;
  const scheduledAt = latest.status === 'scheduled' ? latest.scheduledAt : null;
  const live = latest.status === 'published' && entry.publishedRevisionId === latest.id;
  if (!live && !scheduledAt) { console.log('bỏ qua (đang soạn/duyệt):', row.slug); continue; }
  const pictures = await illustrate(WRITER, codexPicture, latest.data as { title: string; body: string });
  if (!pictures.imageId) continue;
  await saveRevision(WRITER, row.id, latest.version, { ...latest.data, ...pictures }, 'Bổ sung ảnh minh họa');
  for (;;) {
    const now = await getForEdit(WRITER, row.id);
    if (now.latest.status === 'approved') break;
    await transition(WRITER, row.id, now.latest.id, 'advance');
  }
  const { latest: ready } = await getForEdit(WRITER, row.id);
  if (scheduledAt) await transition(WRITER, row.id, ready.id, 'schedule', scheduledAt);
  else await transition(WRITER, row.id, ready.id, 'publish');
  console.log('xong:', row.slug);
}
process.exit(0);
