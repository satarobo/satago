import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const dataDir = () => join(process.cwd(), '.data');

type Keys = { encryption: string; hmac: string };
let cache: Keys | undefined;

/** Khoá mã hoá sinh ngẫu nhiên trên máy, nằm trong .data (không đưa lên git). Mất khoá = không đọc lại được liên hệ. */
export function appKeys(): Keys {
  if (cache) return cache;
  const env = process.env.APP_KEYS;
  if (env) {
    const keys = JSON.parse(env) as Keys;
    if (![keys.encryption, keys.hmac].every((k) => /^[0-9a-f]{64}$/.test(k ?? ''))) throw new Error('APP_KEYS sai định dạng.');
    return (cache = keys);
  }
  // Máy chủ không giữ tệp: tự sinh khoá mới sẽ làm liên hệ của khách không đọc lại được.
  if (process.env.VERCEL) throw new Error('Thiếu APP_KEYS.');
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
  if (process.env.APP_PROVIDERS) fromFile = JSON.parse(process.env.APP_PROVIDERS);
  else if (existsSync(file)) fromFile = JSON.parse(readFileSync(file, 'utf8'));
  return { anthropicApiKey: process.env.ANTHROPIC_API_KEY || fromFile.anthropicApiKey || undefined, telegramBotToken: fromFile.telegramBotToken || undefined };
}
