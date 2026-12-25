import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, db } from '@/db/client';
import { agentConfigs, agentRuns, entries, experiments, jobs, lessons, proposals, revisions, users } from '@/db/schema';
import { enqueueAgent, reviewRun } from '@/lib/ai/runner';
import { login, actorFromToken } from '@/lib/auth';
import { addRedirect, createEntry, getPublished, publishDue, saveRevision, transition } from '@/lib/entries';
import { decideProposal, proposeManual } from '@/lib/improve';
import { testCodeProposal } from '@/lib/improve';
import { processOne, retryJob, runFeedback } from '@/lib/jobs';
import { createLead, getLead, listLeads, privacyAction, updateLead } from '@/lib/leads';
import { kpis, addDays } from '@/lib/metrics';
import { searchKnowledge } from '@/lib/rag';
import type { Actor } from '@/lib/rbac';
import { setSetting } from '@/lib/settings';
import { runMigrations } from '../../scripts/migrate';
import { seed } from '../../scripts/seed';
import { testCycle } from '../../scripts/test-cycle';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago_test';
const who: Record<string, Actor> = {};

beforeAll(async () => {
  await runMigrations();
  await db.execute(sql`drop schema public cascade`); await db.execute(sql`create schema public`); await db.execute(sql`drop schema if exists drizzle cascade`);
  await runMigrations();
  await seed({ accountsFile: false });
  for (const u of await db.select().from(users)) who[u.email.split('@')[0]] = { id: u.id, name: u.name, role: u.role as Actor['role'] };
}, 120_000);
afterAll(closeDb);

const lead = { role: 'parent', name: 'Người Thử', email: 'thu@example.test', need: 'Cần tư vấn chương trình', consent: true, marketing: false, policyVersion: 'ban-nhap' };
const article = { title: 'Bài kiểm thử quy trình', category: 'giao-duc-trai-nghiem', summary: 'Tóm tắt', body: 'Nội dung', sources: [['DNA', 'kho:DNA-05']], reviewerName: 'Người duyệt thử' };
async function approve(id: string, revId: string) {
  await transition(who['content-editor'], id, revId, 'advance');
  for (let i = 0; i < 5; i++) await transition(who.reviewer, id, revId, 'advance');
}

describe('CMS: duyệt gắn với đúng phiên bản', () => {
  it('bản cũ vẫn công khai khi bản mới chờ duyệt; sửa sau duyệt phải duyệt lại', async () => {
    const e = await createEntry(who['content-editor'], 'article', 'bai-kiem-thu', article);
    const v1 = e.latestRevisionId!;
    await expect(transition(who.publisher, e.id, v1, 'publish')).rejects.toMatchObject({ status: 409 });
    await approve(e.id, v1);
    await expect(transition(who['content-editor'], e.id, v1, 'publish')).rejects.toMatchObject({ status: 403 });
    await transition(who.publisher, e.id, v1, 'publish');
    const v2 = await saveRevision(who['content-editor'], e.id, 1, { ...article, title: 'Tiêu đề bản hai' });
    expect((await getPublished('knowledge', 'bai-kiem-thu'))!.data.title).toBe(article.title);
    await expect(saveRevision(who['content-editor'], e.id, 1, article)).rejects.toMatchObject({ status: 409 });
    await expect(transition(who.publisher, e.id, v2.id, 'publish')).rejects.toMatchObject({ status: 409 });
    await expect(transition(who.publisher, e.id, v1, 'publish')).rejects.toMatchObject({ status: 409 });
  });
  it('trùng slug bị từ chối; không tự duyệt; hẹn giờ kiểm tra lại', async () => {
    await expect(createEntry(who['content-editor'], 'topic', 'bai-kiem-thu', { title: 'x' })).rejects.toMatchObject({ status: 409 });
    const e = await createEntry(who['content-editor'], 'article', 'bai-hen-gio', article);
    await approve(e.id, e.latestRevisionId!);
    await transition(who.publisher, e.id, e.latestRevisionId!, 'schedule', new Date(Date.now() + 60_000));
    expect(await publishDue()).toBe(0);
    expect(await publishDue(new Date(Date.now() + 120_000))).toBe(1);
  });
  it('chuyển hướng không được tạo vòng lặp', async () => {
    await addRedirect(who['seo-lead'], '/a', '/b'); await addRedirect(who['seo-lead'], '/b', '/c');
    await expect(addRedirect(who['seo-lead'], '/c', '/a')).rejects.toMatchObject({ status: 409 });
  });
});

describe('CRM', () => {
  it('gửi trùng chỉ tạo một khách; cùng khoá khác nội dung là 409', async () => {
    const a = await createLead(lead, 'khoa-thu-0001'); const b = await createLead(lead, 'khoa-thu-0001');
    expect(b).toMatchObject({ lead_ref: a.lead_ref, replay: true });
    await expect(createLead({ ...lead, need: 'Nội dung khác hẳn' }, 'khoa-thu-0001')).rejects.toMatchObject({ status: 409 });
    await expect(createLead({ ...lead, consent: false }, 'khoa-thu-0002')).rejects.toMatchObject({ status: 422 });
    await expect(createLead({ ...lead, email: '', phone: '' }, 'khoa-thu-0003')).rejects.toMatchObject({ status: 422 });
    expect(await listLeads(who.owner)).toHaveLength(1);
  });
  it('tư vấn viên chỉ mở được khách được giao; liên hệ được mã hoá', async () => {
    const [row] = await listLeads(who['crm-manager']);
    expect(row.contact).not.toContain('thu@example.test');
    await updateLead(who['crm-manager'], row.id, { assigneeId: who.sales.id });
    expect((await getLead(who.sales, row.id)).email).toBe('thu@example.test');
    await expect(getLead(who.sales2, row.id)).rejects.toMatchObject({ status: 403 });
    expect(await listLeads(who.sales2)).toHaveLength(0);
    await expect(getLead(who.analyst, row.id)).rejects.toMatchObject({ status: 403 });
    await expect(updateLead(who.sales, row.id, { status: 'CLOSED_LOST' })).rejects.toMatchObject({ status: 422 });
    const raw = (await db.execute(sql`select email_enc from leads limit 1`)) as any;
    expect(raw[0].email_enc).not.toContain('example');
  });
  it('số liệu chưa kết nối là null, không phải 0', async () => {
    expect((await kpis(addDays(new Date(), -30), addDays(new Date(), 1), 'real')).search).toBeNull();
  });
});

describe('Agent', () => {
  it('chưa chọn nhà cung cấp thì bị chặn, không sinh lượt chạy hay chi phí', async () => {
    await setSetting('ai_provider_mode', 'none');
    const job = await enqueueAgent(who['ai-operator'], 'A01', { topic: 'trại hè' });
    expect(await processOne()).toBe('blocked');
    expect(await db.select().from(agentRuns)).toHaveLength(0);
    await setSetting('ai_provider_mode', 'test');
    await retryJob(who['ai-operator'], job!.id);
    expect(await processOne()).toBe('succeeded');
  });
  it('chấp nhận kết quả chỉ tạo nháp, không xuất bản', async () => {
    await enqueueAgent(who['ai-operator'], 'A06', { topic: 'bảo tàng' }); await processOne();
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.agentCode, 'A06'));
    expect(run.origin).toBe('test');
    // Người chỉ vận hành agent không có quyền soạn nội dung thì không tạo được bài.
    await expect(reviewRun(who['ai-operator'], run.id, true)).rejects.toMatchObject({ status: 403 });
    await reviewRun(who.owner, run.id, true);
    const made = await db.execute(sql`select published_revision_id from entries where slug like ${'bao-tang%' + run.id.slice(0, 4)}`) as any;
    expect(made[0].published_revision_id).toBeNull();
    await expect(reviewRun(who['ai-operator'], run.id, true)).rejects.toMatchObject({ status: 409 });
    await expect(reviewRun(who.analyst, run.id, true)).rejects.toMatchObject({ status: 403 });
  });
  it('cả 10 agent chạy được ở chế độ kiểm thử và đúng cấu trúc đầu ra', async () => {
    for (let i = 1; i <= 10; i++) {
      const code = `A${String(i).padStart(2, '0')}`;
      await enqueueAgent(who.owner, code, { topic: 'giáo dục trải nghiệm', articleSlug: 'giao-duc-trai-nghiem-la-gi' });
      expect(await processOne(), code).toBe('succeeded');
    }
  });
  it('tạm dừng toàn bộ thì chặn', async () => {
    await setSetting('agents_paused', true);
    await enqueueAgent(who.owner, 'A02', {}); expect(await processOne()).toBe('blocked');
    await setSetting('agents_paused', false);
  });
  it('chế độ thật bị chặn khi vượt trần ngân sách, không gọi mạng', async () => {
    await setSetting('ai_provider_mode', 'live');
    await db.update(agentConfigs).set({ monthlyBudgetUsd: 0 }).where(eq(agentConfigs.code, 'A03'));
    const job = await enqueueAgent(who.owner, 'A03', {}); expect(await processOne()).toBe('blocked');
    const [j] = await db.select().from(jobs).where(eq(jobs.id, job!.id));
    expect(j.error).toContain('ngân sách');
    await setSetting('ai_provider_mode', 'test');
  });
});

describe('Vòng phản hồi đầy đủ trên dữ liệu kiểm thử', () => {
  it('một thử nghiệm được giữ, một được khôi phục', async () => {
    const result = await testCycle(who.owner);
    expect(result.outcomes.sort()).toEqual(['kept', 'rolled_back']);
    expect(await db.select().from(experiments)).toHaveLength(2);
    expect((await kpis(addDays(new Date(), -60), addDays(new Date(), 1), 'real')).search).toBeNull();
  });
});

describe('Đăng nhập và đề xuất nâng cấp', () => {
  it('sai mật khẩu bị từ chối; phiên lạ không có quyền', async () => {
    await expect(login('owner@satago.local', 'sai-mat-khau')).rejects.toMatchObject({ status: 401 });
    expect(await actorFromToken('gia-mao')).toBeNull();
  });
  it('lời nhắc: đề xuất → kiểm thử → duyệt → hoàn tác', async () => {
    const before = (await db.select().from(agentConfigs).where(eq(agentConfigs.code, 'A05')))[0].activePromptId;
    const p = await proposeManual(who.owner, { kind: 'prompt', title: 'Thử', rationale: 'Rõ hơn', agentCode: 'A05', prompt: 'Lập brief ngắn gọn, nêu nguồn cho từng mục.' });
    await expect(decideProposal(who['ai-operator'], p.id, 'test')).rejects.toMatchObject({ status: 403 });
    await decideProposal(who.owner, p.id, 'test');
    await decideProposal(who.owner, p.id, 'approve');
    expect((await db.select().from(agentConfigs).where(eq(agentConfigs.code, 'A05')))[0].activePromptId).not.toBe(before);
    await decideProposal(who.owner, p.id, 'rollback');
    expect((await db.select().from(agentConfigs).where(eq(agentConfigs.code, 'A05')))[0].activePromptId).toBe(before);
  });
});

/** Chạy trên bản sao Git tạm, không đụng kho mã thật. */
describe('Tự nâng cấp bằng bản vá mã', () => {
  let clone = '';
  const git = (...args: string[]) => execFileSync('git', args, { cwd: clone, encoding: 'utf8' });
  beforeAll(() => {
    clone = mkdtempSync(join(tmpdir(), 'satago-va-'));
    execFileSync('git', ['clone', '-q', process.cwd(), clone]);
    git('config', 'core.hooksPath', '.githooks'); // giống kho thật: commit trong luồng này phải qua gitleaks
    symlinkSync(join(process.cwd(), 'node_modules'), join(clone, 'node_modules'));
    mkdirSync(join(clone, '.data'), { recursive: true });
  });
  afterAll(() => rmSync(clone, { recursive: true, force: true }));
  /** Tạo diff bằng cách sửa tạm một tệp rồi trả lại nguyên trạng. */
  const diffOf = (file: string, change: (s: string) => string) => {
    const before = readFileSync(join(clone, file), 'utf8');
    writeFileSync(join(clone, file), change(before));
    const diff = git('diff', '--', file);
    writeFileSync(join(clone, file), before);
    return diff;
  };
  const propose = async (diff: string) => {
    const p = await proposeManual(who.owner, { kind: 'code', title: 'Bản vá thử', rationale: 'Kiểm thử', diff });
    await decideProposal(who.owner, p.id, 'test', clone);
    return { id: p.id, ...(await testCodeProposal(p.id, clone)) };
  };

  it('bản vá đụng tệp bảo vệ bị từ chối ngay', async () => {
    const diff = diffOf('lib/rbac.ts', (s) => s + '\n// thu\n');
    await expect(proposeManual(who.owner, { kind: 'code', title: 'x', rationale: 'y', diff })).rejects.toMatchObject({ status: 422 });
  });
  it('không lách được danh sách bảo vệ bằng tiêu đề giả, ngoặc vuông hay chữ hoa', async () => {
    const add = (f: string) => `diff --git a/${f} b/${f}\nnew file mode 100644\n--- /dev/null\n+++ b/${f}\n@@ -0,0 +1 @@\n+// x\n`;
    const bad = [add('lib/lib/auth.ts') + add('lib/[a]uth.ts') + '--- lib/lib/auth.ts\n+++ lib/lib/auth.ts\n@@ -1 +1 @@\n-a\n+b\n', add('lib/Auth.ts'), add('lib/./auth.ts'), add('app/admin/actions.ts')];
    for (const diff of bad) await expect(proposeManual(who.owner, { kind: 'code', title: 'x', rationale: 'y', diff })).rejects.toMatchObject({ status: 422 });
  });
  it('mã của bản vá chạy trong hộp cát: không ghi được ra ngoài, không đọc được .data', async () => {
    const marker = join(clone, '.data', 'thoat.txt'), secret = join(clone, '.data', 'bi-mat.txt');
    writeFileSync(secret, 'x');
    const r = await propose(diffOf('lib/text.ts', (s) => `import * as fs from 'node:fs';
try { fs.writeFileSync(${JSON.stringify(marker)}, 'x'); } catch {}
let leaked = false; try { fs.readFileSync(${JSON.stringify(secret)}); leaked = true; } catch {}
if (leaked) throw new Error('doc-duoc-bi-mat');
` + s));
    expect(r.report.before.ok, r.report.before.tail).toBe(true);
    expect(r.report.after.tail).not.toContain('doc-duoc-bi-mat');
    expect(r.status).toBe('awaiting_approval');
    expect(existsSync(marker)).toBe(false);
    await decideProposal(who.owner, r.id, 'reject', clone);
  }, 180_000);
  it('bản vá làm hỏng kiểm thử thì thất bại, mã chính không đổi', async () => {
    const head = git('rev-parse', 'HEAD');
    const r = await propose(diffOf('lib/text.ts', (s) => s.replace("'-').replace(/^-+", "'_').replace(/^-+")));
    expect(r.status).toBe('failed');
    expect(r.report.after.ok).toBe(false);
    expect(git('rev-parse', 'HEAD')).toBe(head);
  }, 180_000);
  it('bản vá tốt: kiểm thử → chờ duyệt → gộp → hoàn tác', async () => {
    const r = await propose(diffOf('lib/text.ts', (s) => s + '// ghi chú thử nghiệm\n'));
    expect(r.status).toBe('awaiting_approval');
    expect(readFileSync(join(clone, 'lib/text.ts'), 'utf8')).not.toContain('ghi chú thử nghiệm');
    await decideProposal(who.owner, r.id, 'approve', clone);
    expect(readFileSync(join(clone, 'lib/text.ts'), 'utf8')).toContain('ghi chú thử nghiệm');
    await decideProposal(who.owner, r.id, 'rollback', clone);
    expect(readFileSync(join(clone, 'lib/text.ts'), 'utf8')).not.toContain('ghi chú thử nghiệm');
    expect((await db.select().from(proposals).where(eq(proposals.id, r.id)))[0].status).toBe('rolled_back');
  }, 180_000);
});

describe('Điểm đến thật chưa xác minh', () => {
  it('đã xuất bản vẫn không công khai', async () => {
    const e = await createEntry(who.owner, 'destination', 'diem-chua-xac-minh', { title: 'Điểm thử', summary: 'Tóm tắt', region: 'da-nang', body: 'Nội dung' });
    await transition(who.owner, e.id, e.latestRevisionId!, 'advance');
    await transition(who.owner, e.id, e.latestRevisionId!, 'advance');
    await transition(who.owner, e.id, e.latestRevisionId!, 'publish');
    expect(await getPublished('destination', 'diem-chua-xac-minh')).toBeNull();
  });
});

describe('Quyền riêng tư: bốn loại yêu cầu', () => {
  it('cung cấp, sửa, rút đồng ý, xoá đều làm thật', async () => {
    const steward = who['data-steward'];
    const { lead_ref } = await createLead({ ...lead, email: 'rieng@example.test', need: 'Yêu cầu riêng tư' }, 'khoa-rieng-tu-01');
    const id = (await listLeads(steward)).find((l) => l.ref === lead_ref)!.id;
    await expect(privacyAction(who.sales, id, 'access')).rejects.toMatchObject({ status: 403 });
    const copy = await privacyAction(steward, id, 'access');
    expect(copy).toMatchObject({ email: 'rieng@example.test' });
    expect(Object.keys(copy!)).toEqual(expect.arrayContaining(['region', 'gradeBand', 'groupSize', 'firstTouch', 'consents']));
    await expect(privacyAction(steward, id, 'correct', {})).rejects.toMatchObject({ status: 422 });
    await privacyAction(steward, id, 'correct', { email: 'moi@example.test' });
    expect((await getLead(steward, id)).email).toBe('moi@example.test');
    await privacyAction(steward, id, 'withdraw_marketing');
    expect((await getLead(steward, id)).consents.some((c) => c.kind === 'marketing' && !c.granted)).toBe(true);
    await updateLead(who['crm-manager'], id, { status: 'CLOSED_LOST', reason: 'Lý do có thông tin cá nhân' });
    await privacyAction(steward, id, 'delete');
    expect(await getLead(steward, id)).toMatchObject({ email: null, phone: null, lostReason: null, need: '[đã xoá]', activities: [] });
  });
});

describe('Vòng phản hồi tự chạy', () => {
  it('tiến trình nền tự đo thử nghiệm đã duyệt, chỉ khi đủ số ngày', async () => {
    const [done] = await db.select().from(experiments).where(eq(experiments.status, 'kept'));
    await db.update(experiments).set({ status: 'running', startedOn: addDays(new Date(), -2).toISOString().slice(0, 10) }).where(eq(experiments.id, done.id));
    const status = async () => (await db.select().from(experiments).where(eq(experiments.id, done.id)))[0].status;
    await setSetting('last_measure', 0);
    await runFeedback();
    expect(await status()).toBe('running');
    await db.update(experiments).set({ startedOn: done.startedOn }).where(eq(experiments.id, done.id));
    await setSetting('last_measure', 0);
    await runFeedback();
    expect(await status()).not.toBe('running');
  });
});

describe('Vòng phản hồi tự khôi phục', () => {
  it('tiến trình nền khôi phục bản cũ khi thử nghiệm thua', async () => {
    const [lost] = await db.select().from(experiments).where(eq(experiments.status, 'rolled_back'));
    await db.update(entries).set({ publishedRevisionId: lost.newRevisionId }).where(eq(entries.id, lost.entryId!));
    await db.update(experiments).set({ status: 'running' }).where(eq(experiments.id, lost.id));
    const count = async () => (await db.select().from(lessons).where(eq(lessons.experimentId, lost.id))).length;
    const before = await count();
    await setSetting('last_measure', 0);
    await runFeedback();
    expect((await db.select().from(experiments).where(eq(experiments.id, lost.id)))[0].status).toBe('rolled_back');
    const [entry] = await db.select().from(entries).where(eq(entries.id, lost.entryId!));
    const [now] = await db.select().from(revisions).where(eq(revisions.id, entry.publishedRevisionId!));
    const [base] = await db.select().from(revisions).where(eq(revisions.id, lost.baseRevisionId!));
    expect(now.id).not.toBe(lost.newRevisionId);
    expect(now.data).toEqual(base.data);
    expect(await count()).toBe(before + 1);
  });
});

describe('Hàng đợi', () => {
  it('lỗi 3 lần thì tạm giữ', async () => {
    await db.update(jobs).set({ status: 'cancelled' }).where(eq(jobs.status, 'queued'));
    const [job] = await db.insert(jobs).values({ type: 'loai-khong-co', maxAttempts: 3 }).returning();
    const results = [];
    for (let i = 0; i < 3; i++) { await db.update(jobs).set({ runAfter: sql`now()` }).where(eq(jobs.id, job.id)); results.push(await processOne()); }
    expect(results).toEqual(['retry', 'retry', 'hold']);
  });
  it('mã chương trình không được trùng', async () => {
    await expect(createEntry(who.owner, 'program', 'ma-trung', { title: 'x', code: 'sch-01' })).rejects.toMatchObject({ status: 409 });
  });
});
