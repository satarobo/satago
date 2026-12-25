import { eq, sql } from 'drizzle-orm';
import { EXPERIMENT } from '@/config/business';
import { db } from '@/db/client';
import { agentConfigs, experiments, jobs } from '@/db/schema';
import { enqueueAgent, isBlocked, isPermanent, runAgentJob } from './ai/runner';
import { audit } from './audit';
import { publishDue } from './entries';
import { conflict, notFound } from './errors';
import { analyze, measureExperiment } from './feedback/loop';
import { testCodeProposal } from './improve';
import { requirePermission, type Actor } from './rbac';
import { getSetting, setSetting } from './settings';

/** Nhận một việc trong hàng đợi (FOR UPDATE SKIP LOCKED nên nhiều tiến trình không trùng nhau). */
export async function claimJob(now?: Date) {
  // Mặc định dùng đồng hồ của cơ sở dữ liệu (máy ảo có thể lệch giờ với máy chủ).
  const cutoff = now ? sql`${now.toISOString()}` : sql`now()`;
  const rows = await db.execute(sql`
    update jobs set status = 'running', attempts = attempts + 1, started_at = now()
    where id = (select id from jobs where status = 'queued' and run_after <= ${cutoff} order by run_after, created_at limit 1 for update skip locked)
    returning id`);
  const id = (rows as any)[0]?.id;
  if (!id) return null;
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
  return job;
}

export async function processOne(): Promise<string | null> {
  const job = await claimJob();
  if (!job) return null;
  const finish = (status: string, error: string | null = null, extra: Partial<typeof jobs.$inferInsert> = {}) =>
    db.update(jobs).set({ status, error, finishedAt: new Date(), ...extra }).where(eq(jobs.id, job.id));
  try {
    if (job.type === 'agent') await runAgentJob(job);
    else if (job.type === 'analyze') await analyze((job.payload.origin as 'real' | 'test') ?? 'real');
    else if (job.type === 'improve_test') await testCodeProposal(job.payload.proposalId);
    else throw new Error(`Loại việc không hỗ trợ: ${job.type}`);
    await finish('succeeded');
    return 'succeeded';
  } catch (e) {
    const message = (e as Error).message.slice(0, 500);
    if (isBlocked(e)) { await finish('blocked', message, { attempts: job.attempts - 1 }); return 'blocked'; }
    if (isPermanent(e) || job.attempts >= job.maxAttempts) { await finish('hold', message); await audit('system', 'job.hold', job.id, { message }); return 'hold'; }
    await db.update(jobs).set({ status: 'queued', error: message, runAfter: sql`now() + make_interval(secs => ${2 ** job.attempts * 30})` }).where(eq(jobs.id, job.id));
    return 'retry';
  }
}

export async function retryJob(actor: Actor, id: string) {
  requirePermission(actor, 'agent.operate');
  const res = await db.update(jobs).set({ status: 'queued', attempts: 0, error: null, runAfter: sql`now()` }).where(sql`${jobs.id} = ${id} and status in ('hold','blocked','failed','cancelled')`).returning();
  if (!res.length) throw conflict('Chỉ chạy lại được việc bị chặn, tạm giữ hoặc đã huỷ.');
  await audit(actor, 'job.retry', id);
}
export async function cancelJob(actor: Actor, id: string) {
  requirePermission(actor, 'agent.operate');
  const res = await db.update(jobs).set({ status: 'cancelled' }).where(sql`${jobs.id} = ${id} and status in ('queued','hold','blocked')`).returning();
  if (!res.length) throw notFound('Không huỷ được việc này.');
  await audit(actor, 'job.cancel', id);
}

/** Lịch tự động: mặc định tắt; khoá chống trùng theo từng kỳ. */
export async function schedule(now = new Date()) {
  if (await getSetting('agents_paused', false)) return 0;
  let n = 0;
  for (const c of await db.select().from(agentConfigs)) {
    if (!c.enabled || !c.scheduleEnabled) continue;
    const slot = Math.floor(now.getTime() / (c.everyHours * 3600_000));
    if (await enqueueAgent(null, c.code, {}, `sched:${c.code}:${slot}`)) { n++; await db.update(agentConfigs).set({ lastScheduledAt: now }).where(eq(agentConfigs.code, c.code)); }
  }
  return n;
}

const SYSTEM: Actor = { id: null, name: 'Tiến trình đo', role: 'owner' };

/**
 * Phần tự chạy của vòng phản hồi: mỗi ngày phân tích số liệu thật; mỗi giờ đo các thử nghiệm
 * người đã duyệt áp dụng và đủ số ngày (giữ hoặc khôi phục). Không tự áp dụng đề xuất mới.
 */
export async function runFeedback(now = new Date()) {
  const due = async (key: string, ms: number) => {
    if (now.getTime() - (await getSetting<number>(key, 0)) < ms) return false;
    await setSetting(key, now.getTime());
    return true;
  };
  if (await due('last_analyze', 86400_000)) await analyze('real', now);
  if (!(await due('last_measure', 3600_000))) return;
  for (const e of await db.select().from(experiments).where(eq(experiments.status, 'running'))) {
    if (now.getTime() - new Date(e.startedOn!).getTime() < EXPERIMENT.minDays * 86400_000) continue;
    try { await measureExperiment(SYSTEM, e.id, now); } catch (err) { console.error('Không đo được thử nghiệm', e.id, (err as Error).message); }
  }
}

export async function tick(now = new Date()) {
  await publishDue(now);
  await schedule(now);
  await runFeedback(now);
  for (let i = 0; i < 5 && (await processOne()); i++);
}
