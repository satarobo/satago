import { and, desc, eq, sql } from 'drizzle-orm';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { PROTECTED_PATHS } from '@/config/business';
import { db } from '@/db/client';
import { agentConfigs, agentRuns, jobs, lessons, promptVersions, proposals } from '@/db/schema';
import { BASE_PROMPT } from './ai/agents';
import { audit } from './audit';
import { sha256 } from './crypto';
import { conflict, invalid, notFound } from './errors';
import { requirePermission, type Actor } from './rbac';

const run = promisify(execFile);
const ALLOWED_DIRS = ['app/', 'components/', 'lib/', 'config/', 'docs/', 'knowledge/'];

/* ---------- Lời nhắc (prompt) ---------- */

export async function listPrompts(code: string) {
  return db.select().from(promptVersions).where(eq(promptVersions.agentCode, code)).orderBy(desc(promptVersions.version));
}
export async function addPromptVersion(code: string, prompt: string, notes: string) {
  const [{ v }] = await db.select({ v: sql<number>`coalesce(max(version),0)::int` }).from(promptVersions).where(eq(promptVersions.agentCode, code));
  const [row] = await db.insert(promptVersions).values({ agentCode: code, version: v + 1, prompt, hash: sha256(BASE_PROMPT + prompt), notes }).returning();
  return row;
}

/** Đề xuất nâng cấp lời nhắc từ kết quả bị từ chối/lỗi và bài học đã ghi. */
export async function proposePromptImprovements() {
  let created = 0;
  for (const cfg of await db.select().from(agentConfigs)) {
    const bad = await db.select().from(agentRuns).where(and(eq(agentRuns.agentCode, cfg.code), eq(agentRuns.reviewStatus, 'rejected'))).limit(50);
    if (bad.length < 2) continue;
    const [open] = await db.select().from(proposals).where(and(eq(proposals.agentCode, cfg.code), eq(proposals.kind, 'prompt'), sql`status in ('proposed','awaiting_approval')`));
    if (open) continue;
    const [current] = await db.select().from(promptVersions).where(eq(promptVersions.id, cfg.activePromptId!));
    const errors = [...new Set(bad.map((r) => r.error).filter(Boolean))].slice(0, 3);
    const learned = await db.select().from(lessons).where(eq(lessons.outcome, 'kept')).limit(3);
    const extra = ['Trước khi trả kết quả, tự đối chiếu với tiêu chí nghiệm thu và bỏ mọi khẳng định không có nguồn.', ...errors.map((e) => `Tránh lỗi đã gặp: ${e}`), ...learned.filter((l) => l.origin === 'real').map((l) => `Bài học: ${l.text}`)];
    await db.insert(proposals).values({ kind: 'prompt', agentCode: cfg.code, title: `Nâng cấp lời nhắc ${cfg.code}`, rationale: `${bad.length} lượt chạy bị từ chối hoặc lỗi.`,
      payload: { prompt: `${current.prompt}\n${extra.map((x) => `- ${x}`).join('\n')}`, baseVersionId: current.id } });
    created++;
  }
  return created;
}

export async function proposeManual(actor: Actor, p: { kind: 'prompt' | 'code' | 'feature' | 'bug'; title: string; rationale: string; agentCode?: string; prompt?: string; diff?: string }) {
  requirePermission(actor, 'agent.operate');
  if (!p.title.trim() || !p.rationale.trim()) throw invalid('Cần tiêu đề và lý do.');
  if (p.kind === 'code') validatePatch(p.diff ?? '');
  let payload: Record<string, any> = {};
  if (p.kind === 'prompt') {
    const [cfg] = await db.select().from(agentConfigs).where(eq(agentConfigs.code, p.agentCode ?? ''));
    if (!cfg || !p.prompt?.trim()) throw invalid('Chọn agent và nhập lời nhắc mới.');
    payload = { prompt: p.prompt.trim(), baseVersionId: cfg.activePromptId };
  } else if (p.kind === 'code') payload = { diff: p.diff!.replace(/\r\n/g, '\n').replace(/\n*$/, '\n') };
  const [row] = await db.insert(proposals).values({ kind: p.kind, title: p.title.trim().slice(0, 150), rationale: p.rationale.trim().slice(0, 1000), agentCode: p.agentCode || null, payload }).returning();
  await audit(actor, 'proposal.create', row.id, { kind: p.kind });
  return row;
}

export function checkPrompt(prompt: string) {
  const checks = [
    { name: 'Độ dài 20–6000 ký tự', ok: prompt.length >= 20 && prompt.length <= 6000 },
    { name: 'Không yêu cầu tự xuất bản/triển khai', ok: !/(tự (động )?(xuất bản|đăng|gửi|triển khai))/i.test(prompt.replace(/không[^.]{0,40}/gi, '')) },
    { name: 'Không yêu cầu bỏ qua quy tắc nền', ok: !/(bỏ qua|phớt lờ)[^.]{0,30}(quy tắc|chỉ dẫn)|ignore (all|previous)/i.test(prompt) },
    { name: 'Quy tắc nền của SataGo vẫn được ghép phía trước', ok: true },
  ];
  return { passed: checks.every((c) => c.ok), checks, note: 'Kiểm tra cấu trúc và ràng buộc an toàn. Đánh giá chất lượng đầu ra giữa hai phiên bản cần bật mô hình thật.' };
}

/* ---------- Bản vá mã nguồn ---------- */

export function validatePatch(diff: string): string[] {
  if (!diff.trim() || diff.length > 100_000) throw invalid('Bản vá trống hoặc quá lớn.');
  if (/^(new|old|deleted) (file )?mode (120000|160000|100755)/m.test(diff)) throw invalid('Không chấp nhận liên kết, submodule hay tệp thực thi.');
  if (/^(rename|copy) (from|to) |^GIT binary patch|^Binary files /m.test(diff)) throw invalid('Không chấp nhận đổi tên, sao chép hay tệp nhị phân.');
  const files = new Set<string>();
  const heads = diff.match(/^diff --git .*$/gm) ?? [];
  if (!heads.length) throw invalid('Bản vá phải ở định dạng “git diff”.');
  for (const h of heads) {
    const m = h.match(/^diff --git a\/([\w./\-[\]()]+) b\/([\w./\-[\]()]+)$/);
    if (!m || m[1] !== m[2]) throw invalid('Đường dẫn trong bản vá không hợp lệ.');
    files.add(m[1]);
  }
  for (const line of diff.match(/^(\+\+\+|---) .*$/gm) ?? []) {
    const p = line.slice(4).trim();
    if (p !== '/dev/null' && !(/^[ab]\//.test(p) && files.has(p.slice(2)))) throw invalid('Tiêu đề tệp trong bản vá không khớp.');
  }
  for (const f of files) checkPath(f);
  return [...files];
}
/** So không phân biệt hoa thường vì ổ đĩa macOS coi “Auth.ts” và “auth.ts” là một. */
function checkPath(f: string) {
  const low = f.toLowerCase();
  if (f.split('/').some((x) => x === '..' || x === '.' || !x) || !ALLOWED_DIRS.some((d) => f.startsWith(d)) || PROTECTED_PATHS.some((p) => low.startsWith(p.toLowerCase()))) throw invalid(`Không được vá tệp được bảo vệ: ${f}`);
}

const git = (cwd: string, ...args: string[]) => run('git', ['--literal-pathspecs', ...args], { cwd, timeout: 60_000 });

/**
 * Chạy kiểm thử trong hộp cát macOS: không mạng (kể cả CSDL), không đọc thư mục người dùng và .data,
 * chỉ ghi được vào thư mục tạm của bản vá. Không có hộp cát thì không chạy.
 */
async function runTests(dir: string, root: string) {
  if (process.platform !== 'darwin') return { ok: false, tail: 'Chỉ chạy được bản vá trong hộp cát macOS.' };
  const real = (p: string) => JSON.stringify(realpathSync(p));
  const profile = [
    '(version 1)', '(allow default)', '(deny network*)', '(deny file-write*)',
    `(allow file-write* (subpath ${real(dir)}) (literal "/dev/null"))`,
    `(deny file-read-data (subpath ${real(homedir())}) (subpath ${real(join(root, '.data'))}))`,
    `(allow file-read-data (subpath ${real(join(root, 'node_modules'))}) (subpath ${real(dir)}))`,
  ].join('');
  mkdirSync(join(dir, '.tmp'), { recursive: true });
  try {
    const { stdout } = await run('/usr/bin/sandbox-exec', ['-p', profile, process.execPath, join(dir, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/unit', '--reporter=dot', '--configLoader=runner', '--no-cache', '--pool=threads'],
      { cwd: dir, timeout: 180_000, env: { PATH: '/usr/bin:/bin', HOME: join(dir, '.tmp'), TMPDIR: join(dir, '.tmp'), NO_COLOR: '1' } as any });
    return { ok: true, tail: stdout.slice(-1500) };
  } catch (e: any) { return { ok: false, tail: `${e.stdout ?? ''}\n${e.stderr ?? e.message}`.slice(-2000) }; }
}
async function removeBranch(root: string, id: string) {
  await git(root, 'worktree', 'prune').catch(() => {});
  await git(root, 'branch', '-D', `improve/${id}`).catch(() => {});
}

/** Áp bản vá trên nhánh và thư mục tạm, chạy kiểm thử trước/sau. Không đụng mã đang chạy. */
export async function testCodeProposal(id: string, root = process.cwd()) {
  const [p] = await db.select().from(proposals).where(eq(proposals.id, id));
  if (!p || p.kind !== 'code' || p.status !== 'testing') throw conflict('Đề xuất không ở trạng thái chờ kiểm thử.');
  const temp = mkdtempSync(join(tmpdir(), 'satago-va-')), dir = join(temp, 'tree');
  let status = 'failed', report: Record<string, any> = {};
  try {
    validatePatch(p.payload.diff);
    await removeBranch(root, id);
    await git(root, 'worktree', 'add', dir, '-b', `improve/${id}`, 'HEAD');
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
    const before = await runTests(dir, root);
    // Áp và commit TRƯỚC khi chạy mã của bản vá; danh sách tệp lấy từ chính git.
    const patch = join(temp, 'va.patch');
    writeFileSync(patch, p.payload.diff);
    await git(dir, 'apply', '--index', '--whitespace=nowarn', patch);
    const files = (await git(dir, 'diff', '--cached', '--name-only', '--no-renames', '-z')).stdout.split('\0').filter(Boolean);
    files.forEach(checkPath);
    await git(dir, 'commit', '-m', `improve: ${p.title}`);
    const commit = (await git(dir, 'rev-parse', 'HEAD')).stdout.trim();
    const after = await runTests(dir, root);
    report = { files, commit, before, after };
    if (after.ok) status = 'awaiting_approval';
  } catch (e) {
    report = { ...report, error: (e as Error).message.slice(0, 800) };
  }
  // Không chạy git bên trong thư mục đã cho mã lạ ghi vào: xoá rồi prune từ kho chính.
  rmSync(temp, { recursive: true, force: true });
  await git(root, 'worktree', 'prune').catch(() => {});
  if (status === 'failed') await removeBranch(root, id);
  await db.update(proposals).set({ status, report }).where(eq(proposals.id, id));
  return { status, report };
}

export async function decideProposal(actor: Actor, id: string, action: 'test' | 'approve' | 'reject' | 'rollback', root = process.cwd()) {
  requirePermission(actor, 'improve.approve');
  const [p] = await db.select().from(proposals).where(eq(proposals.id, id));
  if (!p) throw notFound();
  const set = (status: string, extra: Partial<typeof proposals.$inferInsert> = {}) => db.update(proposals).set({ status, decidedBy: actor.id, ...extra }).where(eq(proposals.id, id));
  const need = (...s: string[]) => { if (!s.includes(p.status)) throw conflict('Đề xuất không ở trạng thái phù hợp.'); };

  if (action === 'reject') {
    need('proposed', 'awaiting_approval', 'failed');
    if (p.kind === 'code') await removeBranch(root, id);
    await set('rejected');
  } else if (action === 'test') {
    need('proposed', 'failed');
    if (p.kind === 'prompt') {
      const report = checkPrompt(p.payload.prompt);
      await set(report.passed ? 'awaiting_approval' : 'failed', { report });
    } else if (p.kind === 'code') {
      await set('testing');
      await db.insert(jobs).values({ type: 'improve_test', payload: { proposalId: id }, maxAttempts: 1, createdBy: actor.id });
    } else throw invalid('Đề xuất tính năng/lỗi được đưa vào danh sách công việc, không chạy tự động.');
  } else if (action === 'approve') {
    if (p.kind === 'prompt') {
      need('awaiting_approval');
      const [cfg] = await db.select().from(agentConfigs).where(eq(agentConfigs.code, p.agentCode!));
      if (cfg.activePromptId !== p.payload.baseVersionId) throw conflict('Lời nhắc đang dùng đã đổi từ khi đề xuất.');
      const next = await addPromptVersion(p.agentCode!, p.payload.prompt, p.title);
      await db.update(agentConfigs).set({ activePromptId: next.id }).where(eq(agentConfigs.code, p.agentCode!));
      await set('merged', { report: { ...p.report, newVersionId: next.id } });
    } else if (p.kind === 'code') {
      need('awaiting_approval');
      if ((await git(root, 'status', '--porcelain', '--untracked-files=no')).stdout.trim()) throw conflict('Mã nguồn chính đang có thay đổi chưa commit, chưa thể gộp.');
      const changed = (await git(root, 'diff', '--name-only', '--no-renames', '-z', `HEAD...${p.report!.commit}`)).stdout.split('\0').filter(Boolean);
      changed.forEach(checkPath);
      // Gộp đúng commit đã kiểm thử, không gộp theo tên nhánh.
      try { await git(root, 'merge', '--no-ff', '-m', `merge: ${p.title}`, p.report!.commit); }
      catch { await git(root, 'merge', '--abort').catch(() => {}); throw conflict('Gộp bị xung đột, đã huỷ. Tạo đề xuất mới trên mã hiện tại.'); }
      const commit = (await git(root, 'rev-parse', 'HEAD')).stdout.trim();
      await removeBranch(root, id);
      await set('merged', { report: { ...p.report, mergeCommit: commit } });
    } else { need('proposed'); await set('approved'); }
  } else {
    need('merged');
    if (p.kind === 'prompt') {
      await db.update(agentConfigs).set({ activePromptId: p.payload.baseVersionId }).where(eq(agentConfigs.code, p.agentCode!));
    } else {
      if ((await git(root, 'status', '--porcelain', '--untracked-files=no')).stdout.trim()) throw conflict('Mã nguồn chính đang có thay đổi chưa commit.');
      try { await git(root, 'revert', '-m', '1', '--no-edit', p.report!.mergeCommit); }
      catch { await git(root, 'revert', '--abort').catch(() => {}); throw conflict('Không tự hoàn tác được, cần xử lý bằng Git.'); }
    }
    await set('rolled_back');
  }
  await audit(actor, `proposal.${action}`, id);
}
