import { readFileSync } from 'node:fs';
import { closeDb } from '../db/client';
import { readKeywordCsv, upsertKeywords } from '../lib/keywords';

// Đọc (không sửa) tệp từ khóa đã có. Dùng: npm run seed:keywords -- "<đường dẫn csv>"
const file = process.argv[2];
if (!file) throw new Error('Thiếu đường dẫn tệp CSV.');
console.log(await upsertKeywords(readKeywordCsv(readFileSync(file, 'utf8'), 'SEO_AI_AGENT V1.1')));
await closeDb();
