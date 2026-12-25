'use server';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ROLES, SESSION_HOURS } from '@/config/business';
import { kindSpec, type Kind } from '@/config/fields';
import { db } from '@/db/client';
import { agentConfigs, entries, sessions, users } from '@/db/schema';
import { enqueueAgent, reviewRun } from '@/lib/ai/runner';
import { saveAsset } from '@/lib/assets';
import { audit } from '@/lib/audit';
import { login, logout } from '@/lib/auth';
import { addRedirect, createEntry, saveRevision, setArchived, transition, type Action } from '@/lib/entries';
import { AppError, invalid } from '@/lib/errors';
import { analyze, applyExperiment, measureExperiment, propose, rejectExperiment, rollbackExperiment } from '@/lib/feedback/loop';
import { decideProposal, proposeManual, proposePromptImprovements } from '@/lib/improve';
import { cancelJob, retryJob } from '@/lib/jobs';
import { importKeywords, scoreKeyword } from '@/lib/keywords';
import { privacyAction, updateLead } from '@/lib/leads';
import { importSearchCsv } from '@/lib/metrics';
import { rollbackLessons } from '@/lib/growth/learn';
import { addCompetitor } from '@/lib/growth/spy';
import { approvePlan, rejectPlan } from '@/lib/growth/writer';
import { requirePermission, type Actor } from '@/lib/rbac';
import { getActor, COOKIE } from '@/lib/session';
import { setSetting, siteUrl } from '@/lib/settings';

export type State = { ok: boolean | null; message?: string; errors?: Record<string, string> };

async function act(fn: (actor: Actor) => Promise<string | void>): Promise<State> {
  const actor = await getActor();
  if (!actor) return { ok: false, message: 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.' };
  try {
    const message = (await fn(actor)) || 'Đã lưu.';
    revalidatePath('/', 'layout');
    return { ok: true, message };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, message: e.message, errors: e.fieldErrors };
    console.error(e);
    return { ok: false, message: 'Có lỗi hệ thống, thao tác chưa thực hiện.' };
  }
}
const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const fileText = async (f: FormData) => {
  const file = f.get('file') as File | null;
  if (!file?.size) throw invalid('Chọn tệp CSV.');
  if (file.size > 900_000) throw invalid('Tệp quá lớn (tối đa 900 KB).');
  return { text: await file.text(), name: file.name.slice(0, 60) };
};

export async function loginAction(_: State, f: FormData): Promise<State> {
  try {
    const token = await login(s(f, 'email'), String(f.get('password') ?? ''));
    (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: siteUrl().startsWith('https:'), path: '/', maxAge: SESSION_HOURS * 3600 });
  } catch (e) {
    if (e instanceof AppError) return { ok: false, message: e.message };
    console.error(e);
    return { ok: false, message: 'Không đăng nhập được. Kiểm tra cơ sở dữ liệu đang chạy.' };
  }
  redirect('/admin');
}
export async function logoutAction() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await logout(token);
  jar.delete(COOKIE);
  redirect('/admin/login');
}

function readData(kind: string, f: FormData) {
  const data: Record<string, any> = {};
  for (const field of kindSpec(kind).fields) {
    const raw = String(f.get(field.name) ?? '').replace(/\r\n/g, '\n');
    if (field.type === 'multi') data[field.name] = f.getAll(field.name).map(String).filter((v) => v in field.options!);
    else if (field.type === 'bool') data[field.name] = f.get(field.name) === 'on';
    else if (field.type === 'number') { const n = Number(raw); if (raw.trim() && (!Number.isInteger(n) || n < 0)) throw invalid(`“${field.label}” phải là số nguyên không âm.`); data[field.name] = raw.trim() ? n : null; }
    else if (field.type === 'lines') data[field.name] = raw.split('\n').map((x) => x.trim()).filter(Boolean);
    else if (field.type === 'pairs') data[field.name] = raw.split('\n').filter((x) => x.trim()).map((x) => { const i = x.indexOf('|'); return i < 0 ? [x.trim(), ''] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
    else data[field.name] = raw.trim();
    if (raw.length > 40_000) throw invalid(`“${field.label}” quá dài.`);
  }
  return data;
}

export async function createEntryAction(_: State, f: FormData): Promise<State> {
  const kind = s(f, 'kind') as Kind;
  let target = '';
  const result = await act(async (a) => {
    if (!kindSpec(kind)) throw invalid('Loại không hợp lệ.');
    const e = await createEntry(a, kind, s(f, 'slug'), readData(kind, f));
    target = `/admin/${kindSpec(kind).area}/${e.id}`;
  });
  if (target) redirect(target);
  return result;
}
export async function saveEntryAction(_: State, f: FormData) {
  return act(async (a) => {
    const [entry] = await db.select({ kind: entries.kind }).from(entries).where(eq(entries.id, s(f, 'id')));
    if (!entry) throw invalid('Không tìm thấy nội dung.');
    const rev = await saveRevision(a, s(f, 'id'), Number(s(f, 'version')), readData(entry.kind, f));
    return `Đã lưu phiên bản ${rev.version} (nháp).`;
  });
}
export async function workflowAction(_: State, f: FormData) {
  return act(async (a) => {
    const action = s(f, 'action') as Action | 'archive' | 'restore';
    if (action === 'archive' || action === 'restore') { await setArchived(a, s(f, 'id'), action === 'archive'); return 'Đã cập nhật.'; }
    const at = s(f, 'scheduledAt');
    await transition(a, s(f, 'id'), s(f, 'revisionId'), action, at ? new Date(`${at}:00+07:00`) : undefined);
    return 'Đã chuyển trạng thái.';
  });
}

export async function leadAction(_: State, f: FormData) {
  return act(async (a) => {
    await updateLead(a, s(f, 'id'), { status: f.has('status') ? s(f, 'status') : undefined, reason: s(f, 'reason'), note: s(f, 'note'), assigneeId: f.has('assigneeId') ? s(f, 'assigneeId') || null : undefined });
  });
}
export async function privacyFormAction(_: State, f: FormData) {
  return act(async (a) => {
    const type = s(f, 'type') as 'correct' | 'delete' | 'withdraw_marketing';
    if (!['correct', 'delete', 'withdraw_marketing'].includes(type)) throw invalid('Loại yêu cầu không hợp lệ.');
    if (type === 'delete' && f.get('confirm') !== 'on') throw invalid('Hãy tick xác nhận trước khi xoá dữ liệu cá nhân (không hoàn tác được).');
    await privacyAction(a, s(f, 'id'), type, { name: s(f, 'name'), organization: s(f, 'organization'), email: s(f, 'email'), phone: s(f, 'phone') });
    return 'Đã xử lý yêu cầu.';
  });
}

export async function keywordImportAction(_: State, f: FormData) {
  return act(async (a) => {
    const { text, name } = await fileText(f);
    const r = await importKeywords(a, text, `csv:${name}`, s(f, 'mode') !== 'save');
    return `${r.saved ? 'Đã nhập' : 'Chạy thử'}: ${r.total} dòng, ${r.added} mới, ${r.duplicates} trùng.`;
  });
}
export async function keywordScoreAction(_: State, f: FormData) {
  return act(async (a) => {
    const factors = Object.fromEntries(['relevance', 'intent', 'gap', 'demand', 'trend'].flatMap((k) => (s(f, k) === '' ? [] : [[k, Math.max(0, Math.min(1, Number(s(f, k))))]])));
    await scoreKeyword(a, s(f, 'id'), factors, { plannedFor: s(f, 'plannedFor') || null });
  });
}
export async function metricsImportAction(_: State, f: FormData) {
  return act(async (a) => {
    const { text } = await fileText(f);
    const r = await importSearchCsv(a, text, s(f, 'mode') !== 'save');
    return `${r.saved ? 'Đã nhập' : 'Chạy thử'}: ${r.valid} dòng hợp lệ, ${r.invalid} dòng lỗi. ${r.errors.slice(0, 3).join('; ')}`;
  });
}
export async function redirectAction(_: State, f: FormData) {
  return act(async (a) => { await addRedirect(a, s(f, 'from'), s(f, 'to')); });
}
export async function loopAction(_: State, f: FormData) {
  return act(async (a) => {
    const op = s(f, 'op'), id = s(f, 'id');
    if (op === 'analyze') {
      requirePermission(a, 'seo.edit');
      const origin = s(f, 'origin') === 'test' ? 'test' : 'real';
      const found = await analyze(origin);
      return found.length ? `Phát hiện ${found.length} vấn đề.` : 'Chưa phát hiện vấn đề (hoặc chưa đủ dữ liệu).';
    }
    if (op === 'propose') { await propose(a, id); return 'Đã tạo đề xuất thử nghiệm.'; }
    if (op === 'apply') { await applyExperiment(a, id); return 'Đã áp dụng và xuất bản. Đo lại sau khi có đủ dữ liệu.'; }
    if (op === 'reject') { await rejectExperiment(a, id); return 'Đã từ chối.'; }
    if (op === 'measure') { const d = await measureExperiment(a, id); return d.pending ? d.reason : `Kết quả: ${d.reason}`; }
    if (op === 'rollback') { await rollbackExperiment(a, id); return 'Đã khôi phục bản trước.'; }
    throw invalid('Thao tác không hợp lệ.');
  });
}

export async function agentAction(_: State, f: FormData) {
  return act(async (a) => {
    const op = s(f, 'op'), id = s(f, 'id');
    if (op === 'run') { await enqueueAgent(a, id, { topic: s(f, 'topic'), notes: s(f, 'notes'), articleSlug: s(f, 'articleSlug') }); return 'Đã đưa vào hàng đợi. Tiến trình nền sẽ xử lý (npm run worker).'; }
    if (op === 'accept' || op === 'refuse') return reviewRun(a, id, op === 'accept');
    if (op === 'retry') { await retryJob(a, id); return 'Đã xếp hàng lại.'; }
    if (op === 'cancel') { await cancelJob(a, id); return 'Đã huỷ.'; }
    if (op === 'pause' || op === 'resume') { requirePermission(a, 'agent.operate'); await setSetting('agents_paused', op === 'pause'); await audit(a, `agents.${op}`, 'all'); return op === 'pause' ? 'Đã tạm dừng toàn bộ.' : 'Đã chạy lại.'; }
    if (op === 'config') {
      requirePermission(a, 'agent.admin');
      const budget = Number(s(f, 'budget')), every = Number(s(f, 'everyHours'));
      if (!(budget >= 0 && budget <= 1000) || !(Number.isInteger(every) && every >= 1)) throw invalid('Ngân sách 0–1000 USD; chu kỳ là số giờ nguyên ≥ 1.');
      await db.update(agentConfigs).set({ monthlyBudgetUsd: budget, everyHours: every, enabled: f.get('enabled') === 'on', scheduleEnabled: f.get('scheduleEnabled') === 'on' }).where(eq(agentConfigs.code, id));
      await audit(a, 'agent.config', id, { budget, every });
      return 'Đã lưu cấu hình.';
    }
    throw invalid('Thao tác không hợp lệ.');
  });
}
export async function proposalAction(_: State, f: FormData) {
  return act(async (a) => {
    const op = s(f, 'op');
    if (op === 'scan') { requirePermission(a, 'agent.operate'); return `Tạo ${await proposePromptImprovements()} đề xuất mới.`; }
    if (op === 'create') { await proposeManual(a, { kind: s(f, 'kind') as any, title: s(f, 'title'), rationale: s(f, 'rationale'), agentCode: s(f, 'agentCode'), prompt: s(f, 'prompt'), diff: String(f.get('diff') ?? '') }); return 'Đã tạo đề xuất.'; }
    await decideProposal(a, s(f, 'id'), op as 'test' | 'approve' | 'reject' | 'rollback');
    return 'Đã ghi nhận.';
  });
}

export async function assetAction(_: State, f: FormData) {
  return act(async (a) => {
    const row = await saveAsset(a, f.get('file') as File, { alt: s(f, 'alt'), rightsStatus: s(f, 'rightsStatus'), licenseNote: s(f, 'licenseNote') });
    return `Đã tải lên. Mã ảnh: ${row.id}`;
  });
}
export async function settingsAction(_: State, f: FormData) {
  return act(async (a) => {
    const op = s(f, 'op');
    if (op === 'provider') {
      requirePermission(a, 'settings.manage');
      const mode = s(f, 'mode');
      if (!['none', 'test', 'live', 'cli'].includes(mode)) throw invalid('Chế độ không hợp lệ.');
      await setSetting('ai_provider_mode', mode); await audit(a, 'settings.provider', mode);
      return 'Đã đổi chế độ nhà cung cấp AI.';
    }
    if (op === 'user') {
      requirePermission(a, 'users.manage');
      const id = s(f, 'id'), role = s(f, 'role'), active = f.get('active') === 'on';
      if (!(role in ROLES)) throw invalid('Vai trò không hợp lệ.');
      if (id === a.id && (!active || role !== 'owner')) throw invalid('Không thể tự khoá hoặc hạ quyền chính mình.');
      await db.update(users).set({ role, active }).where(eq(users.id, id));
      await db.delete(sessions).where(eq(sessions.userId, id));
      await audit(a, 'user.update', id, { role, active });
      return 'Đã cập nhật tài khoản. Người này cần đăng nhập lại.';
    }
    throw invalid('Thao tác không hợp lệ.');
  });
}

export async function growthAction(_: State, f: FormData): Promise<State> {
  return act(async (actor) => {
    requirePermission(actor, 'entry.publish');
    const op = s(f, 'op');
    if (op === 'approve') { await approvePlan(actor, s(f, 'id')); return 'Đã duyệt.'; }
    if (op === 'reject') await rejectPlan(actor, s(f, 'id'));
    else if (op === 'pause' || op === 'resume') await setSetting('growth_paused', op === 'pause');
    else if (op === 'auto-on' || op === 'auto-off') await setSetting('autopilot', op === 'auto-on');
    else if (op === 'competitor') { if (!(await addCompetitor(actor, s(f, 'domain')))) throw invalid('Tên miền chưa đúng.'); }
    else if (op === 'rollback') await rollbackLessons(actor);
    else throw invalid('Thao tác không hợp lệ.');
    await audit(actor, `growth.${op}`, s(f, 'id') || s(f, 'domain') || '-');
  });
}
