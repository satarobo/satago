import { chmodSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { closeDb } from '../db/client';
import { dataDir } from '../lib/keys';
import { newPairCode, telegramApi } from '../lib/telegram/bot';

/** Nhập token ẩn, kiểm tra với Telegram, lưu vào .data (không lên git). */
const rl = createInterface({ input: process.stdin, output: process.stdout });
process.stdout.write('Dán token bot lấy từ @BotFather rồi nhấn Enter (không hiện lên màn hình): ');
(rl as any)._writeToOutput = () => {};
const token = await new Promise<string>((r) => rl.question('', (v) => r(v.trim())));
rl.close();
console.log('');
if (!/^\d+:[\w-]{30,}$/.test(token)) { console.error('Token chưa đúng dạng. Chưa lưu gì.'); process.exit(1); }
const me = await telegramApi(token)!('getMe', {});
mkdirSync(dataDir(), { recursive: true });
const file = join(dataDir(), 'providers.json');
const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
writeFileSync(file, JSON.stringify({ ...old, telegramBotToken: token }), { mode: 0o600 });
chmodSync(file, 0o600);
console.log(`Đã lưu. Mở Telegram, nhắn cho @${me.username} dòng sau trong 15 phút:\n\n   /ghep ${await newPairCode()}\n\nTiến trình nền (npm run worker) phải đang chạy.`);
await closeDb();
