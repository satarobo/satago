import { timingSafeEqual } from 'node:crypto';
import { sha256 } from './crypto';

/** So khớp mã bí mật; thiếu cấu hình thì luôn từ chối. */
export const secretMatches = (given: string | null, expected: string | undefined) =>
  Boolean(given && expected && expected.length >= 16) && timingSafeEqual(Buffer.from(sha256(given!)), Buffer.from(sha256(expected!)));
