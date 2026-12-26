import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimits } from '@/db/schema';
import { sha256 } from './crypto';
import { AppError } from './errors';

/** Giới hạn tần suất dùng chung giữa mọi tiến trình web (lưu ở cơ sở dữ liệu, khoá đã băm nên không giữ IP hay email). */
export async function rateLimit(key: string, max: number, windowMs: number) {
  const start = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const [row] = await db.insert(rateLimits).values({ key: sha256(key), windowStart: start, hits: 1 })
    .onConflictDoUpdate({ target: rateLimits.key, set: {
      hits: sql`case when ${rateLimits.windowStart} = excluded.window_start then ${rateLimits.hits} + 1 else 1 end`, windowStart: sql`excluded.window_start`,
    } }).returning({ hits: rateLimits.hits });
  if (row.hits > max) throw new AppError(429, 'RATE_LIMITED', 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.');
}
/** Dọn các khoá đã cũ hơn một ngày. */
export const pruneRateLimits = () => db.delete(rateLimits).where(sql`${rateLimits.windowStart} < now() - interval '1 day'`);
