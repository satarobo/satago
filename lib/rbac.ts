import { PERMISSIONS, type Permission, type Role } from '@/config/business';
import { forbidden } from './errors';

export type Actor = { id: string | null; name: string; role: Role };

export const can = (actor: Actor, permission: Permission) => actor.role === 'owner' || (PERMISSIONS[permission] as readonly string[]).includes(actor.role);
export function requirePermission(actor: Actor, permission: Permission) {
  if (!can(actor, permission)) throw forbidden();
}
