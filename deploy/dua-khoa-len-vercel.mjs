// Chủ dự án tự chạy: nhập mật khẩu Supabase (ẩn), chép khoá từ VPS sang Vercel. Không in giá trị nào ra màn hình.
//   node deploy/dua-khoa-len-vercel.mjs
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const REF = 'ihrrqowwfpliovoimysc', HOST = process.env.SUPABASE_POOLER ?? 'aws-1-ap-southeast-1.pooler.supabase.com', VPS = 'satarobo-vps', CLI = 'vercel@69.10.0';
const die = (m) => { console.error(`\n${m}`); process.exit(1); };
const ssh = (cmd, input) => { const r = spawnSync('ssh', [VPS, cmd], { input, encoding: 'utf8' }); if (r.status) die(`Lỗi khi nối VPS: ${r.stderr.trim()}`); return r.stdout; };
const root = fileURLToPath(new URL('..', import.meta.url)); // chạy từ thư mục nào cũng được
const push = (name, value) => {
  const r = spawnSync(`npx -y ${CLI} env add ${name} production --sensitive --force --scope sata-robo`, { input: value, encoding: 'utf8', shell: true, cwd: root });
  if (r.status) die(`Chưa đưa được ${name} lên Vercel:\n${`${r.stdout}${r.stderr}`.replaceAll(value, '***').trim().slice(-600)}`);
  console.log(`✓ ${name}`);
};
if (process.argv[2] === '--thu') { push('BIEN_THU', 'gia-tri-gia-de-thu'); process.exit(0); }

// Lần trước đã nhập đúng mật khẩu thì dùng lại, không hỏi nữa.
let session = ssh('cat ~/satago/.data/supabase-url.txt 2>/dev/null || true').trim();
if (!session) {
const rl = createInterface({ input: process.stdin, output: process.stdout });
process.stdout.write('Dán mật khẩu database SataGo trên Supabase rồi nhấn Enter (không hiện lên màn hình): ');
rl._writeToOutput = () => {};
const password = await new Promise((r) => rl.question('', (v) => r(v.trim())));
rl.close(); console.log('');
if (password.length < 8) die('Mật khẩu quá ngắn, chưa làm gì.');
const url = (port) => `postgres://postgres.${REF}:${encodeURIComponent(password)}@${HOST}:${port}/postgres`;

// Thử kết nối trước (cổng 5432), dùng máy Postgres sẵn có trên VPS. Đạt mới lưu.
const inDb = 'cd ~/satago && docker compose --env-file deploy/.env -f deploy/compose.yml exec -T db';
const test = spawnSync('ssh', [VPS, `${inDb} sh -c 'read -r U; psql "$U?sslmode=require" -Atc "select 1"'`], { input: `${url(5432)}\n`, encoding: 'utf8' });
if (test.stdout?.trim() !== '1') die('Không vào được Supabase: kiểm tra lại mật khẩu. Chưa lưu gì.');
console.log('✓ Mật khẩu đúng');
ssh('umask 077; cat > ~/satago/.data/supabase-url.txt', `${url(5432)}\n`);
console.log('✓ Đã lưu trên VPS để chép dữ liệu');
  session = url(5432);
}

const values = {
  DATABASE_URL: session.replace(':5432/', ':6543/'),
  APP_KEYS: ssh('cat ~/satago/.data/keys.json').trim(),
  APP_PROVIDERS: ssh('cat ~/satago/.data/providers.json').trim(),
  CRON_SECRET: randomBytes(32).toString('hex'),
};
for (const [name, value] of Object.entries(values)) push(name, value);
console.log('\nXong. Quay lại chat và nhắn "da chay xong".');
