import { GROWTH } from '@/config/growth';

const shift = GROWTH.utcOffsetHours * 3600_000;
export const vnDay = (d = new Date()) => new Date(d.getTime() + shift).toISOString().slice(0, 10);
export const vnClock = (d = new Date()) => new Date(d.getTime() + shift).toISOString().slice(11, 16);
export const vnAt = (day: string, clock: string) => new Date(Date.parse(`${day}T${clock}:00.000Z`) - shift);
