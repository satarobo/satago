import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { GROWTH } from '@/config/growth';
import { getSetting, setSetting } from '../settings';

/**
 * Gọi Claude Code trên máy (dùng gói đăng nhập sẵn, không cần khoá API).
 * Cách ly hoàn toàn: không công cụ (trừ WebSearch khi tìm nguồn), không MCP, không hook, không cài đặt của người dùng,
 * chạy trong thư mục trống. Đầu vào là dữ liệu web lạ nên tuyệt đối không cấp thêm quyền.
 */
export async function runCli(a: { system: string; user: string; schema: Record<string, unknown>; model: string; webSearch?: boolean; timeoutMs?: number }) {
  const day = `cli_calls:${new Date().toISOString().slice(0, 10)}`;
  const used = await getSetting<number>(day, 0);
  if (used >= GROWTH.cliDailyCalls) throw new Error(`Đã chạm trần ${GROWTH.cliDailyCalls} lượt gọi Claude trong ngày.`);
  await setSetting(day, used + 1);
  const { $schema: _, ...schema } = a.schema as any;
  const tools = a.webSearch ? 'WebSearch' : '';
  const args = ['-p', '--safe-mode', '--tools', tools, ...(tools ? ['--allowedTools', tools] : []), '--strict-mcp-config', '--setting-sources', '',
    '--disable-slash-commands', '--no-session-persistence', '--system-prompt', a.system, '--output-format', 'json', '--model', a.model, '--json-schema', JSON.stringify(schema)];
  // Bỏ khoá API và biến của phiên Claude Code đang mở để luôn dùng đúng gói đăng nhập.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC_|CLAUDE)/.test(k))) as NodeJS.ProcessEnv;
  const cwd = mkdtempSync(join(tmpdir(), 'satago-cli-'));
  try {
    const out = await new Promise<string>((resolve, reject) => {
      const child = execFile(process.env.CLAUDE_BIN ?? join(homedir(), '.local/bin/claude'), args, { cwd, env, timeout: a.timeoutMs ?? 600_000, maxBuffer: 8_000_000 },
        (error, stdout) => (error && !stdout ? reject(new Error(`Claude Code lỗi: ${error.killed ? 'quá thời gian' : error.message.slice(0, 200)}`)) : resolve(stdout)));
      child.stdin!.end(a.user);
    });
    const res = JSON.parse(out);
    if (res.is_error || res.subtype !== 'success') throw new Error(`Claude Code không trả được kết quả: ${String(res.result ?? res.subtype).slice(0, 200)}`);
    const value = res.structured_output ?? JSON.parse(String(res.result).replace(/^[^{]*|[^}]*$/g, ''));
    return { value, inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
