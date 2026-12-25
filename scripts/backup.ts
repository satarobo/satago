/** Sao lưu CSDL + ảnh tải lên + khoá mã hoá vào .data/backups/<thời điểm>/. Cần Docker đang chạy. */
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const name = process.env.BACKUP_DB ?? 'satago';
if (!/^[a-z0-9_]+$/.test(name)) throw new Error('Tên cơ sở dữ liệu không hợp lệ');
const dir = join(process.cwd(), '.data', 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(dir, { recursive: true, mode: 0o700 });
const dump = execFileSync('docker', ['compose', 'exec', '-T', 'db', 'pg_dump', '-U', 'satago', '-Fc', name], { maxBuffer: 512 * 1024 * 1024 });
writeFileSync(join(dir, 'db.dump'), dump, { mode: 0o600 });
for (const item of ['uploads', 'keys.json']) {
  const from = join(process.cwd(), '.data', item);
  if (existsSync(from)) cpSync(from, join(dir, item), { recursive: true });
}
if (existsSync(join(dir, 'keys.json'))) chmodSync(join(dir, 'keys.json'), 0o600);
console.log(`Đã sao lưu vào ${dir} (${Math.round(statSync(join(dir, 'db.dump')).size / 1024)} KB).`);
console.log('Bản sao lưu chứa dữ liệu khách và khoá giải mã: giữ kín, không gửi qua kênh công khai.');
