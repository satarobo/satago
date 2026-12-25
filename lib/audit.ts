import { db } from '@/db/client';
import { auditLogs } from '@/db/schema';
import type { Actor } from './rbac';

export async function audit(actor: Actor | 'system' | 'public', action: string, target: string, detail?: Record<string, unknown>) {
  const who = typeof actor === 'string' ? { actorId: null, actor } : { actorId: actor.id, actor: `${actor.name} (${actor.role})` };
  await db.insert(auditLogs).values({ ...who, action, target, detail });
}
