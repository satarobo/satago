/** Khôi phục bản sao lưu mới nhất vào CSDL tạm, đối chiếu số dòng rồi xoá CSDL tạm. Không đụng CSDL đang dùng. */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SCRATCH = 'satago_restore_check';
const root = join(process.cwd(), '.data', 'backups');
const latest = existsSync(root) ? readdirSync(root).sort().at(-1) : undefined;
if (!latest) throw new Error('Chưa có bản sao lưu. Chạy npm run backup trước.');
const source = process.env.BACKUP_DB ?? 'satago';
const pg = (args: string[], input?: Buffer) => execFileSync('docker', ['compose', 'exec', '-T', 'db', ...args], { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const count = (db: string) => pg(['psql', '-U', 'satago', '-d', db, '-At', '-c',
  `select table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) c from %I', table_name), false, true, '')))[1]::text from information_schema.tables where table_schema='public' order by 1`]).trim();

pg(['dropdb', '-U', 'satago', '--if-exists', SCRATCH]);
pg(['createdb', '-U', 'satago', SCRATCH]);
try {
  pg(['pg_restore', '-U', 'satago', '-d', SCRATCH, '--exit-on-error'], readFileSync(join(root, latest, 'db.dump')));
  const restored = count(SCRATCH), live = count(source);
  const diff = restored.split('\n').filter((l) => !live.split('\n').includes(l));
  console.log(`Khôi phục ${latest}: ${restored.split('\n').length} bảng.`);
  console.log(diff.length ? `Khác với CSDL đang dùng (có thể do thay đổi sau lúc sao lưu): ${diff.join(', ')}` : 'Số dòng mọi bảng khớp.');
} finally { pg(['dropdb', '-U', 'satago', '--if-exists', SCRATCH]); }
