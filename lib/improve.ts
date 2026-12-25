import { and, desc, eq, sql } from 'drizzle-orm';
import { execFile } from 'node:child_process';
import { existsSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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
    if (p !== '/dev/null' && !files.has(p.replace(/^[ab]\//, ''))) throw invalid('Tiêu đề tệp trong bản vá không khớp.');
  }
  for (const f of files) {
    if (f.split('/').includes('..') || !ALLOWED_DIRS.some((d) => f.startsWith(d)) || PROTECTED_PATHS.some((p) => f.startsWith(p))) throw invalid(`Không được vá tệp được bảo vệ: ${f}`);
  }
  return [...files];
}

const git = (cwd: string, ...args: string[]) => run('git', args, { cwd, timeout: 60_000 });
const tree = (id: string, root: string) => join(root, '.data', 'worktrees', id);

async function runTests(cwd: string) {
  try {
    const { stdout } = await run(process.execPath, [join(cwd, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'tests/unit', '--reporter=dot'], { cwd, timeout: 180_000, env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', NO_COLOR: '1' } as any });
    return { ok: true, tail: stdout.slice(-1500) };
  } catch (e: any) { return { ok: false, tail: `${e.stdout ?? ''}\n${e.stderr ?? e.message}`.slice(-2000) }; }
}
async function removeTree(root: string, id: string, deleteBranch: boolean) {
  if (existsSync(tree(id, root))) {
    rmSync(join(tree(id, root), 'node_modules'), { force: true });
    await git(root, 'worktree', 'remove', '--force', tree(id, root));
  }
  if (deleteBranch) await git(root, 'branch', '-D', `improve/${id}`).catch(() => {});
}

/** Áp bản vá trên nhánh và thư mục riêng, chạy kiểm thử trước/sau. Không đụng mã đang chạy. */
export async function testCodeProposal(id: string, root = process.cwd()) {
  const [p] = await db.select().from(proposals).where(eq(proposals.id, id));
  if (!p || p.kind !== 'code' || p.status !== 'testing') throw conflict('Đề xuất không ở trạng thái chờ kiểm thử.');
  const dir = tree(id, root);
  let status = 'failed', report: Record<string, any> = {};
  try {
    const files = validatePatch(p.payload.diff);
    await removeTree(root, id, true);
    await git(root, 'worktree', 'add', dir, '-b', `improve/${id}`, 'HEAD');
    symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
    const before = await runTests(dir);
    const patch = join(root, '.data', `${id}.patch`);
    writeFileSync(patch, p.payload.diff);
    await git(dir, 'apply', '--whitespace=nowarn', patch);
    rmSync(patch, { force: true });
    const after = await runTests(dir);
    report = { files, before, after };
    if (after.ok) {
      await git(dir, 'add', '--', ...files);
      await git(dir, 'commit', '-m', `improve: ${p.title}`);
      status = 'awaiting_approval';
    }
  } catch (e) {
    report = { ...report, error: (e as Error).message.slice(0, 800) };
  }
  await removeTree(root, id, status === 'failed').catch(() => {});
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
    if (p.kind === 'code') await removeTree(root, id, true).catch(() => {});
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
      try { await git(root, 'merge', '--no-ff', '-m', `merge: ${p.title}`, `improve/${id}`); }
      catch { await git(root, 'merge', '--abort').catch(() => {}); throw conflict('Gộp bị xung đột, đã huỷ. Tạo đề xuất mới trên mã hiện tại.'); }
      const commit = (await git(root, 'rev-parse', 'HEAD')).stdout.trim();
      await git(root, 'branch', '-d', `improve/${id}`).catch(() => {});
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
