import { eq, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AI, ROLES } from '../config/business';
import { closeDb, db } from '../db/client';
import { agentConfigs, entries, revisions, users } from '../db/schema';
import { AGENTS } from '../lib/ai/agents';
import { hashPassword } from '../lib/crypto';
import { createEntry, publishRevision } from '../lib/entries';
import { addPromptVersion } from '../lib/improve';
import { dataDir } from '../lib/keys';
import { readKeywordCsv, upsertKeywords } from '../lib/keywords';
import { ingestKnowledge } from '../lib/rag';
import type { Actor } from '../lib/rbac';
import { SEEDS } from './seed-content';

/** Chạy lại được: chỉ thêm phần còn thiếu, không ghi đè nội dung đã sửa. */
export async function seed({ accountsFile = true } = {}) {
  mkdirSync(dataDir(), { recursive: true });
  const report: Record<string, unknown> = {};
  let made = 0;
  for (const role of [...Object.keys(ROLES), 'sales2']) {
    const email = `${role.replace(/_/g, '-')}@satago.local`;
    const [found] = await db.select().from(users).where(eq(users.email, email));
    if (found) continue;
    const password = randomBytes(12).toString('base64url');
    const real = role === 'sales2' ? 'sales' : (role as keyof typeof ROLES);
    await db.insert(users).values({ email, name: role === 'sales2' ? 'Tư vấn viên 2' : ROLES[real as keyof typeof ROLES], role: real, passwordHash: hashPassword(password) });
    if (accountsFile) appendFileSync(join(dataDir(), 'tai-khoan-quan-tri.txt'), `${email}\t${password}\n`, { mode: 0o600 });
    made++;
  }
  report.accounts = made;

  for (const a of AGENTS) {
    const [found] = await db.select().from(agentConfigs).where(eq(agentConfigs.code, a.code));
    if (found) continue;
    const prompt = await addPromptVersion(a.code, a.prompt, 'Phiên bản khởi tạo');
    await db.insert(agentConfigs).values({ code: a.code, name: a.name, everyHours: a.everyHours, monthlyBudgetUsd: AI.defaultMonthlyBudgetUsd, maxAttempts: AI.maxAttempts, model: AI.defaultModel, activePromptId: prompt.id });
  }

  const owner: Actor = { id: null, name: 'Khởi tạo', role: 'owner' };
  let content = 0;
  for (const s of SEEDS) {
    const found = await db.execute(sql`select 1 from entries where kind = ${s.kind} and slug = ${s.slug}`);
    if ((found as any).length) continue;
    const data = { ...s.data };
    for (const key of ['itinerary', 'faqs', 'sources']) if (data[key]) data[key] = data[key].map((x: any) => (Array.isArray(x) ? x : [x.title, x.url]));
    const entry = await createEntry(owner, s.kind, s.slug, data, s.origin);
    const [rev] = await db.select().from(revisions).where(eq(revisions.id, entry.latestRevisionId!));
    await db.update(revisions).set({ status: 'approved', approvedAt: new Date(), note: 'Khởi tạo từ bộ DNA' }).where(eq(revisions.id, rev.id));
    const [row] = await db.select().from(entries).where(eq(entries.id, entry.id));
    await publishRevision(row, { ...rev, status: 'approved' });
    content++;
  }
  report.content = content;
  report.knowledgeChunks = await ingestKnowledge();
  const dir = join(process.cwd(), 'knowledge', 'keywords');
  const rows = [...readKeywordCsv(readFileSync(join(dir, 'seo-100.csv'), 'utf8'), 'seo-100'), ...readKeywordCsv(readFileSync(join(dir, 'master-500.csv'), 'utf8'), 'master-500')];
  report.keywords = await upsertKeywords(rows);
  return report;
}

if (process.argv[1]?.endsWith('seed.ts')) {
  console.log(JSON.stringify(await seed(), null, 2));
  console.log('Tài khoản quản trị (nếu mới tạo) nằm ở .data/tai-khoan-quan-tri.txt');
  await closeDb();
}
