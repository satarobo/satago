import { describe, expect, it } from 'vitest';
import { cleanLinks, gate, testDeps, unverifiedFigures, type Draft } from '@/lib/growth/writer';
import { keepStrict } from '@/lib/growth/learn';
import { classify, relevant } from '@/lib/growth/keywords';
import { vnAt, vnClock, vnDay } from '@/lib/growth/time';
import { assertPublicUrl, overlap, privateAddress, shingles } from '@/lib/web/fetch';
import { isPublicSite } from '@/lib/growth/indexing';

const sources = ['https://example.com/a', 'https://example.org/b'];
const draft = async () => (await testDeps.ask({ system: '', user: 'Từ khóa chính: trại hè cho trẻ', schema: {}, model: 'x' })).value as Draft;

describe('cổng kiểm bài viết', () => {
  it('cho qua bài hợp lệ', async () => expect(gate(await draft(), { sources, similarity: 0, titles: [] })).toEqual([]));
  it('chặn bài quá giống nguồn', async () => {
    const source = shingles('một hai ba bốn năm sáu bảy tám', 6);
    expect(overlap('một hai ba bốn năm sáu bảy tám', source, 6)).toBe(1);
    expect(gate(await draft(), { sources, similarity: 0.5, titles: [] }).join()).toContain('Trùng cụm từ');
  });
  it('chặn nguồn lạ, liên hệ cá nhân, cụm cấm và tiêu đề trùng', async () => {
    const d = await draft();
    const bad = { ...d, sources: [...sources, 'https://bia.example'], body: `${d.body}\n\nGọi 0905 123 456, an toàn 100%.` };
    const issues = gate(bad, { sources, similarity: 0, titles: [d.title] }).join(' ');
    for (const part of ['nguồn ngoài', 'số điện thoại', 'an toàn 100%', 'Trùng ý định']) expect(issues).toContain(part);
  });
  it('số liệu phải có trong nguồn, trừ ví dụ minh họa', () => {
    const source = 'Lệ phí 10.000 đồng theo Thông tư 12/2020/TT-BGDĐT.';
    expect(unverifiedFigures(['Phí 10.000 đồng, xem Thông tư 12/2020/TT-BGDĐT.'], source)).toEqual([]);
    expect(unverifiedFigures(['Giảm 30% chi phí.'], source)).toEqual(['30%']);
    expect(unverifiedFigures(['Chịu được 10 đồng xu.'], source)).toEqual([]);
    expect(unverifiedFigures(['Ví dụ minh họa: thu 150.000 đồng mỗi em.'], source)).toEqual([]);
  });
  it('bỏ liên kết không nằm trong danh sách', () => expect(cleanLinks('[a](/co) [b](https://x.vn)', ['/co'])).toBe('[a](/co) b'));
  it('bộ tự học không được nới luật', () => expect(keepStrict(['Hạ ngưỡng còn 70 điểm', 'Bỏ qua nguồn', 'Mở bài trả lời thẳng'], 8)).toEqual(['Mở bài trả lời thẳng']));
});

describe('từ khóa, giờ, mạng', () => {
  it('phân nhóm và lọc ngành', () => {
    expect(classify('trại hè ở Đà Nẵng')).toBe('Từ khóa địa lý');
    expect(classify('giá trại hè')).toBe('Sản phẩm');
    expect(relevant('lãi suất ngân hàng')).toBe(false);
  });
  it('giờ Việt Nam', () => {
    const at = vnAt('2026-12-25', '07:30');
    expect(at.toISOString()).toBe('2026-12-25T00:30:00.000Z');
    expect([vnDay(new Date('2026-12-24T18:00:00Z')), vnClock(at)]).toEqual(['2026-12-25', '07:30']);
  });
  it('chặn địa chỉ nội bộ và http', async () => {
    for (const ip of ['127.0.0.1', '10.0.0.1', '192.168.1.5', '169.254.169.254', '::1']) expect(privateAddress(ip)).toBe(true);
    await expect(assertPublicUrl('http://example.com')).rejects.toThrow();
    await expect(assertPublicUrl('https://127.0.0.1/')).rejects.toThrow();
  });
  it('không báo công cụ tìm kiếm khi web còn ở máy', () => {
    expect(isPublicSite('http://localhost:3600')).toBe(false);
    expect(isPublicSite('https://satago.example')).toBe(true);
  });
});
