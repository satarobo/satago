// Cài hoặc gỡ dịch vụ chạy 24/7 (LaunchAgent của macOS). Ghi file NGOÀI thư mục dự án: chỉ chạy khi đã đồng ý.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const dir = join(homedir(), 'Library', 'LaunchAgents');
const jobs = { 'vn.satago.web': 'npm run -s start', 'vn.satago.agent': 'npm run -s worker' };
const xml = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ctl = (...a) => { try { execFileSync('launchctl', a, { stdio: 'pipe' }); return true; } catch { return false; } };
const action = process.argv[2];
if (!['install', 'uninstall', 'status'].includes(action)) { console.log('Dùng: node scripts/service.mjs install|uninstall|status'); process.exit(1); }
for (const [label, cmd] of Object.entries(jobs)) {
  const file = join(dir, `${label}.plist`), target = `gui/${userInfo().uid}`;
  if (action === 'status') { console.log(label, ctl('print', `${target}/${label}`) ? 'đang cài' : 'chưa cài'); continue; }
  ctl('bootout', `${target}/${label}`);
  if (action === 'uninstall') { if (existsSync(file)) rmSync(file); console.log('Đã gỡ', label); continue; }
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(root, '.data'), { recursive: true });
  // Đợi cơ sở dữ liệu (máy ảo Docker) lên rồi mới chạy.
  const run = `cd '${root.replace(/'/g, "'\\''")}' && (docker info >/dev/null 2>&1 || colima start) && docker compose up -d --wait && exec ${cmd}`;
  writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>-c</string><string>${xml(run)}</string></array>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(process.env.PATH)}</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>60</integer>
<key>StandardOutPath</key><string>${xml(join(root, '.data', `${label}.log`))}</string>
<key>StandardErrorPath</key><string>${xml(join(root, '.data', `${label}.log`))}</string>
</dict></plist>\n`);
  console.log(ctl('bootstrap', target, file) ? 'Đã cài' : 'Không nạp được', label);
}
