import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, db } from '@/db/client';
import { competitorPages, contentPlan, entries, keywords, leads } from '@/db/schema';
import { trends } from '@/lib/growth/keywords';
import { learn } from '@/lib/growth/learn';
import { growthTick, reports } from '@/lib/growth/scheduler';
import { addCompetitor, spy } from '@/lib/growth/spy';
import { vnAt, vnDay } from '@/lib/growth/time';
import { planDay, testDeps, WRITER, writeArticle } from '@/lib/growth/writer';
import { illustrate } from '@/lib/growth/image';
import { upsertKeywords } from '@/lib/keywords';
import { createGiftLead, createLead, privacyAction } from '@/lib/leads';
import { getSetting, setSetting } from '@/lib/settings';
import { handle, newPairCode, pairedChat, type Api } from '@/lib/telegram/bot';
import { notifyNewLeads } from '@/lib/telegram/leads';
import { runMigrations } from '../../scripts/migrate';
import { seed } from '../../scripts/seed';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago_test';
const sent: { method: string; body: any }[] = [];
const api: Api = async (method, body) => { sent.push({ method, body }); return {}; };
const msg = (chat: number, text: string) => ({ message: { chat: { id: chat, type: 'private' }, text } });
const button = (chat: number, data: string) => ({ callback_query: { id: 'c', data, message: { chat: { id: chat, type: 'private' } } } });
// Lấy ngày mai để khung giờ chắc chắn còn ở phía trước.
const day = vnDay(new Date(Date.now() + 86400_000)), now = vnAt(day, '05:00');

beforeAll(async () => {
  await runMigrations();
  await db.execute(sql`drop schema public cascade`); await db.execute(sql`create schema public`); await db.execute(sql`drop schema if exists drizzle cascade`);
  await runMigrations();
  await seed({ accountsFile: false });
  await setSetting('ai_provider_mode', 'test');
  await upsertKeywords(['trại hè khoa học cho học sinh tiểu học', 'tham quan bảo tàng cùng con nhỏ', 'kỹ năng sống qua chuyến dã ngoại', 'nông trại giáo dục cuối tuần cho bé']
    .map((term, i) => ({ term, intent: '', group: `Nhóm ${i}`, channel: '', targetUrl: '', priority: 'P1', source: 'kiểm thử' })));
}, 120_000);
afterAll(closeDb);

describe('agent viết bài', () => {
  it('lên đúng 3 bài một ngày, gọi lại không thêm', async () => {
    expect((await planDay(now, day)).length).toBe(3);
    expect((await planDay(now, day)).length).toBe(0);
  });
  it('tắt tự đăng thì bài chờ duyệt; bật thì hẹn đúng khung giờ', async () => {
    const [a, b] = await db.select().from(contentPlan).where(eq(contentPlan.day, day)).orderBy(contentPlan.slot);
    expect((await writeArticle(a.id, testDeps))?.status).toBe('review');
    await setSetting('autopilot', true);
    const done = await writeArticle(b.id, testDeps);
    expect(done?.status).toBe('approved');
    expect(done?.publishAt?.toISOString()).toBe(vnAt(day, b.slot).toISOString());
    const [e] = await db.select().from(entries).where(eq(entries.id, done!.entryId!));
    expect(e.origin).toBe('sample');
  });
  it('bài chấm dưới 85 thì giữ lại, không tạo nội dung', async () => {
    const c = (await db.select().from(contentPlan).where(eq(contentPlan.status, 'planned')))[0];
    const low = { ...testDeps, ask: async (x: Parameters<typeof testDeps.ask>[0]) => (x.system.includes('NGƯỜI CHẤM') ? { value: { accuracy: 20, brand: 15, value: 15, privacy: 15, seo: 5, blockers: [], notes: ['yếu'] } } : testDeps.ask(x)) };
    expect(await writeArticle(c.id, low)).toBeNull();
    const [after] = await db.select().from(contentPlan).where(eq(contentPlan.id, c.id));
    expect([after.status, after.score, after.entryId]).toEqual(['held', 70, null]);
  });
});

describe('telegram', () => {
  it('chỉ ghép bằng đúng mã; người lạ bị bỏ qua', async () => {
    const code = await newPairCode();
    await handle(api, msg(9, '/ghep 000000'));
    await handle(api, msg(9, '/tamdung'));
    expect([sent.length, await pairedChat(), await getSetting('growth_paused', false)]).toEqual([0, 0, false]);
    await handle(api, msg(7, `/ghep ${code}`));
    expect(await pairedChat()).toBe(7);
    await handle(api, msg(9, `/ghep ${code}`));
    expect(await pairedChat()).toBe(7);
  });
  it('nút duyệt gắn với đúng bản, bấm hai lần không đăng hai lần', async () => {
    const [p] = await db.select().from(contentPlan).where(eq(contentPlan.status, 'review'));
    const [e] = await db.select().from(entries).where(eq(entries.id, p.entryId!));
    await handle(api, button(7, `ok:${p.id}:00000000`));
    expect((await db.select().from(contentPlan).where(eq(contentPlan.id, p.id)))[0].status).toBe('review');
    await handle(api, button(7, `ok:${p.id}:${e.latestRevisionId!.slice(0, 8)}`));
    const [after] = await db.select().from(contentPlan).where(eq(contentPlan.id, p.id));
    expect(['approved', 'published']).toContain(after.status);
    await handle(api, button(7, `ok:${p.id}:${e.latestRevisionId!.slice(0, 8)}`));
    expect(sent.at(-1)!.body.text).toBe('Bài này đã được xử lý.');
  });
  it('báo khách mới đúng một lần, không lộ thông tin liên hệ, gửi lỗi thì gửi lại', async () => {
    const { lead_ref } = await createLead({ role: 'school', name: 'Nguyễn Thử Nghiệm', phone: '0900000123', email: 'thu@example.com', need: 'Cần tư vấn riêng cho trường', region: 'da-nang', groupSize: 40, consent: true, policyVersion: 'x' }, 'telegram-test-1');
    const broken: Api = async () => { throw new Error('Telegram sendMessage: lỗi mạng'); };
    expect(await notifyNewLeads(null)).toBe(0);
    expect(await notifyNewLeads(broken)).toBe(0);
    const from = sent.length;
    expect(await notifyNewLeads(api)).toBeGreaterThan(0);
    expect(await notifyNewLeads(api)).toBe(0);
    const mine = sent.slice(from).filter((s) => s.body.text.includes(lead_ref));
    expect(mine.length).toBe(1);
    expect(mine[0].body.chat_id).toBe(7);
    expect(mine[0].body.text).toContain('Đà Nẵng');
    expect(mine[0].body.text).toContain('/admin/crm/');
    expect(sent.slice(from).map((s) => s.body.text).join('\n')).not.toMatch(/Nguyễn|0900000123|example\.com|tư vấn riêng/);
    // Xoá theo yêu cầu cũng xoá lịch sử hoạt động: không được coi là khách mới lần nữa.
    const [lead] = await db.select().from(leads).where(eq(leads.ref, lead_ref));
    await privacyAction({ id: null, name: 'Kiểm thử', role: 'owner' }, lead.id, 'delete');
    expect(await notifyNewLeads(api)).toBe(0);
  });
  it('dừng thì không lên bài mới', async () => {
    await handle(api, msg(7, '/tamdung'));
    const before = (await db.select().from(contentPlan)).length;
    await growthTick({ send: async () => true, writer: testDeps }, vnAt('2030-01-01', '05:00'));
    expect((await db.select().from(contentPlan)).length).toBe(before);
  });
  it('báo cáo mỗi mốc giờ một lần, lỡ nhiều mốc chỉ gửi mốc mới nhất', async () => {
    const out: string[] = [];
    const env = { send: async (t: string) => (out.push(t), true) };
    await reports(env, vnAt(day, '22:00'));
    await reports(env, vnAt(day, '22:05'));
    expect(out.length).toBe(1);
  });
});

describe('xu hướng và tự học', () => {
  it('chủ đề đang lên báo thành từ khóa nhóm Xu hướng', async () => {
    const date = new Date().toUTCString();
    await trends({ feed: async () => `<rss><channel><item><title>Mùa trại hè mới</title><link>https://x.example/a</link><pubDate>${date}</pubDate></item></channel></rss>`, suggest: async () => ['trại hè quân đội cho học sinh'] });
    expect((await db.select().from(keywords).where(eq(keywords.group, 'Xu hướng'))).length).toBe(1);
  });
  it('vẫn học tiếp sau hơn 30 bài', async () => {
    await db.insert(contentPlan).values(Array.from({ length: 40 }, (_, i) => ({ day: '2025-01-01', slot: '07:30', keyword: `cũ ${i}`, status: 'held', score: 80, origin: 'real' })));
    await setSetting('writer_lessons', { version: 1, lessons: [], criteria: [], learnedFrom: 33, at: '' });
    const out = await learn(async () => ({ value: { lessons: ['Mở bài trả lời thẳng'], criteria: [] } }));
    expect(out?.learnedFrom).toBe(40);
  });
});

describe('quà tặng và đối thủ', () => {
  it('nhận quà tạo một khách trong CRM, gửi lại không trùng, thiếu đồng ý thì từ chối', async () => {
    const input = { name: 'Người Thử', email: 'thu@example.com', consent: true, page: '/kien-thuc/x' };
    expect((await createGiftLead(input)).created).toBe(true);
    expect((await createGiftLead(input)).created).toBe(false);
    await expect(createGiftLead({ ...input, consent: false })).rejects.toThrow();
    expect((await db.select().from(leads).where(sql`${leads.idempotencyKey} like 'qua:%'`)).length).toBe(1);
  });
  it('lần đầu lấy mốc, lần sau mới báo bài mới của đối thủ', async () => {
    expect(await addCompetitor(WRITER, 'https://www.doithu.example/abc')).toBe('doithu.example');
    let urls = ['https://doithu.example/trai-he-cu'];
    const http = { sitemaps: async () => [], get: async (u: string) => (u.endsWith('.xml') ? `<urlset>${urls.map((x) => `<url><loc>${x}</loc></url>`).join('')}</urlset>` : '<title>Trại hè rừng thông cho học sinh</title>') };
    expect((await spy(http)).filter((s) => s.kind === 'viết bài')).toEqual([]);
    urls = [...urls, 'https://doithu.example/trai-he-moi'];
    expect((await spy(http)).filter((s) => s.kind === 'viết bài').length).toBe(1);
    expect((await db.select().from(competitorPages)).length).toBe(2);
  });
});

describe('ảnh bài viết', () => {
  const data = { title: 'Bài thử', body: '## Một\n\nx\n\n## Hai\n\nx\n\n## Ba\n\nx' };
  it('vẽ ảnh bìa và ảnh giữa bài; vẽ hỏng thì bỏ qua, không chặn đăng bài', async () => {
    const webp = Buffer.from('RIFF\x04\x00\x00\x00WEBPVP8 ', 'latin1');
    const ok = await illustrate(WRITER, async () => webp, data);
    expect([Boolean(ok.imageId), Boolean(ok.imageId2)]).toEqual([true, true]);
    expect(await illustrate(WRITER, async () => { throw new Error('hết lượt'); }, data)).toEqual({});
  });
});
