import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const dataDir = () => join(process.cwd(), '.data');

type Keys = { encryption: string; hmac: string };
let cache: Keys | undefined;

/** Khoá mã hoá sinh ngẫu nhiên trên máy, nằm trong .data (không đưa lên git). Mất khoá = không đọc lại được liên hệ. */
export function appKeys(): Keys {
  if (cache) return cache;
  const file = join(dataDir(), 'keys.json');
  if (!existsSync(file)) {
    mkdirSync(dataDir(), { recursive: true });
    try {
      writeFileSync(file, JSON.stringify({ encryption: randomBytes(32).toString('hex'), hmac: randomBytes(32).toString('hex') }), { mode: 0o600, flag: 'wx' });
    } catch (e: any) { if (e.code !== 'EEXIST') throw e; }
  }
  return (cache = JSON.parse(readFileSync(file, 'utf8')) as Keys);
}

export function providerConfig(): { anthropicApiKey?: string; telegramBotToken?: string } {
  const file = join(dataDir(), 'providers.json');
  let fromFile: { anthropicApiKey?: string; telegramBotToken?: string } = {};
  if (existsSync(file)) fromFile = JSON.parse(readFileSync(file, 'utf8'));
  return { anthropicApiKey: process.env.ANTHROPIC_API_KEY || fromFile.anthropicApiKey || undefined, telegramBotToken: fromFile.telegramBotToken || undefined };
}
