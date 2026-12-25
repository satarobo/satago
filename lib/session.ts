import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { actorFromToken } from './auth';
import type { Actor } from './rbac';

export const COOKIE = 'sg_session';
export const getActor = async (): Promise<Actor | null> => actorFromToken((await cookies()).get(COOKIE)?.value);
export async function requireActor() {
  const actor = await getActor();
  if (!actor) redirect('/admin/login');
  return actor;
}
