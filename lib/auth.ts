import { and, eq, gt } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { SESSION_HOURS, type Role } from '@/config/business';
import { db } from '@/db/client';
import { sessions, users } from '@/db/schema';
import { audit } from './audit';
import { hashPassword, sha256, verifyPassword } from './crypto';
import { AppError } from './errors';
import { rateLimit } from './guard';
import type { Actor } from './rbac';

const DUMMY = hashPassword('khong-ton-tai');

export async function login(email: string, password: string): Promise<string> {
  const key = email.toLowerCase().trim();
  await rateLimit(`login:${key}`, 6, 5 * 60_000);
  await rateLimit('login:all', 120, 5 * 60_000);
  const [user] = await db.select().from(users).where(eq(users.email, key));
  const ok = verifyPassword(password, user?.passwordHash ?? DUMMY);
  if (!user || !user.active || !ok) throw new AppError(401, 'BAD_LOGIN', 'Email hoặc mật khẩu không đúng.');
  const token = randomBytes(32).toString('base64url');
  await db.insert(sessions).values({ tokenHash: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + SESSION_HOURS * 3600_000) });
  await audit({ id: user.id, name: user.name, role: user.role as Role }, 'auth.login', user.id);
  return token;
}
export async function actorFromToken(token: string | undefined): Promise<Actor | null> {
  if (!token) return null;
  const [row] = await db.select({ id: users.id, name: users.name, role: users.role, active: users.active })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())));
  return row?.active ? { id: row.id, name: row.name, role: row.role as Role } : null;
}
export const logout = (token: string) => db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
