import { z } from 'zod';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import { guardContent } from '../content-guard';
import { normalize, slugify } from '../text';

export const BASE_PROMPT = `Bạn là trợ lý nội bộ SataGo, hệ sinh thái du lịch giáo dục và trải nghiệm ứng dụng công nghệ. Trả lời tiếng Việt, chuyên nghiệp, gần gũi, chính xác. SataGo không có mảng Media; SataMediaAI phụ trách sản xuất/truyền thông theo brief. Ưu tiên giá trị học tập, an toàn, sự minh bạch và quyền riêng tư. Chỉ dựa vào thông tin xác minh; gắn nhãn đề xuất/giả định/chưa xác minh. Không tự tạo giá, lịch trình bán, chứng chỉ, thành tích, lời chứng thực, số khách, trạng thái app hoặc thay đổi DNA. Không cam kết an toàn tuyệt đối, không thu thông tin định danh, ảnh, vị trí, sức khỏe của trẻ qua kênh tư vấn. Không tự gửi, xuất bản, triển khai, mua hay chia sẻ; mọi kết quả chỉ là đề xuất chờ người duyệt.`;

const s = z.string(), list = z.array(z.string());
const wrap = <T extends z.ZodRawShape>(shape: T) => z.object({
  output: z.object(shape), sources: z.array(z.object({ url: s, locator: s })), assumptions: list, risk_flags: list, confidence: z.number(),
});

export type AgentInput = { topic: string; notes: string; keywords: string[]; pages: { path: string; title: string; summary: string }[]; article: { id: string; slug: string; data: Record<string, any> } | null; metrics: Record<string, unknown>; knowledge: { source: string; locator: string; content: string }[] };
export type AgentDef = {
  code: string; name: string; task: string; permissions: string[]; prompt: string; everyHours: number; acceptance: string;
  needsArticle?: boolean; output: z.ZodObject<any>; test: (i: AgentInput) => Record<string, any>;
};

const read = ['Đọc kho tri thức đã duyệt', 'Đọc nội dung đã xuất bản', 'Chỉ tạo đề xuất chờ duyệt'];
const topicOf = (i: AgentInput) => i.topic || i.article?.data.title || i.keywords[0] || 'giáo dục trải nghiệm';
const cut = (v: string, n: number) => (v.length <= n ? v : `${v.slice(0, n - 1).trimEnd()}…`);

export const AGENTS: AgentDef[] = [
  { code: 'A01', name: 'Nghiên cứu từ khóa', task: 'Gợi ý từ khóa ứng viên từ chủ đề hạt giống và kho tri thức.', permissions: read, everyHours: 168,
    prompt: 'Đề xuất từ khóa tiếng Việt theo ý định tìm kiếm cho chủ đề được giao, không trùng danh sách đã có. Không đưa ra lượng tìm kiếm hay độ khó vì chưa có nguồn đo.',
    acceptance: 'Không trùng từ đã có; mỗi từ có ý định; không có số liệu tự đặt.',
    output: wrap({ keywords: z.array(z.object({ term: s, intent: s, group: s, target_url: s })) }),
    test: (i) => ({ keywords: ['là gì', 'cho học sinh tiểu học', 'cho phụ huynh'].map((x) => ({ term: `${topicOf(i).toLowerCase()} ${x}`, intent: 'thông tin', group: 'dài/sâu', target_url: '/kien-thuc' })) }) },
  { code: 'A02', name: 'Theo dõi xu hướng', task: 'Gợi ý chủ đề theo mùa vụ để kiểm chứng.', permissions: read, everyHours: 168,
    prompt: 'Liệt kê chủ đề mùa vụ đáng kiểm chứng cho du lịch giáo dục Việt Nam. Ghi rõ đây là giả thuyết cho đến khi có dữ liệu Google Trends hoặc nguồn được phép.',
    acceptance: 'Mỗi chủ đề có khung thời gian và cách kiểm chứng.',
    output: wrap({ trends: z.array(z.object({ topic: s, window: s, relevance: s, how_to_verify: s })) }),
    test: (i) => ({ trends: [{ topic: `Chuẩn bị trại hè: ${topicOf(i)}`, window: 'Tháng 3–5', relevance: 'cao (giả định)', how_to_verify: 'So sánh trên Google Trends khi được kết nối' }] }) },
  { code: 'A03', name: 'Nghiên cứu đối thủ', task: 'Phân tích khoảng trống nội dung từ ghi chú SERP do người dùng cung cấp.', permissions: read, everyHours: 720,
    prompt: 'Từ ghi chú quan sát SERP trong phần “Ghi chú”, nêu ý định tìm kiếm và khoảng trống nội dung. Không tự truy cập web, không sao chép nội dung đối thủ, không bịa URL.',
    acceptance: 'Chỉ trích URL có trong ghi chú; không sao chép.',
    output: wrap({ gaps: z.array(z.object({ intent: s, gap: s, source_url: s })) }),
    test: (i) => ({ gaps: [{ intent: 'thông tin', gap: i.notes ? `Cần bài trả lời trực tiếp: ${cut(i.notes, 120)}` : 'Chưa có ghi chú SERP — cần người quan sát bổ sung trước khi phân tích.', source_url: '' }] }) },
  { code: 'A04', name: 'Chiến lược SEO', task: 'Gom cụm, đề xuất trang trụ cột, bản đồ URL, cảnh báo ăn thịt từ khóa.', permissions: read, everyHours: 168,
    prompt: 'Gom từ khóa thành cụm, mỗi ý định chỉ một URL chuẩn. Ưu tiên URL đã tồn tại. Nêu rõ nguy cơ hai trang cạnh tranh cùng ý định.',
    acceptance: 'Mỗi cụm một URL chuẩn; có cảnh báo trùng ý định.',
    output: wrap({ clusters: z.array(z.object({ name: s, pillar_url: s, keywords: list, warning: s })) }),
    test: (i) => ({ clusters: [{ name: topicOf(i), pillar_url: `/kien-thuc/${slugify(topicOf(i))}`, keywords: i.keywords.slice(0, 8), warning: i.pages.some((p) => normalize(p.title).includes(normalize(topicOf(i)))) ? 'Đã có trang cùng chủ đề — cập nhật thay vì tạo mới.' : '' }] }) },
  { code: 'A05', name: 'Lập kế hoạch nội dung', task: 'Lập dàn ý, brief nguồn và nút kêu gọi.', permissions: read, everyHours: 168,
    prompt: 'Lập brief bài viết: đối tượng, ý định, dàn ý H2, nguồn nội bộ cần dùng, nút kêu gọi và đường dẫn nội bộ.',
    acceptance: 'Dàn ý ≥3 mục; CTA là đường dẫn nội bộ.',
    output: wrap({ title: s, audience: s, outline: list, source_brief: list, cta_label: s, cta_href: s }),
    test: (i) => ({ title: `${topicOf(i)}: hướng dẫn cho nhà trường và phụ huynh`, audience: 'Giáo viên, phụ huynh', outline: ['Mục tiêu học tập', 'Trước chuyến đi', 'Trong chuyến đi', 'Sau chuyến đi'], source_brief: i.knowledge.slice(0, 3).map((k) => `${k.source} — ${k.locator}`), cta_label: 'Nhận khung lịch trình và checklist', cta_href: '/tu-van?role=teacher' }) },
  { code: 'A06', name: 'Viết bài', task: 'Viết bản nháp từ kho tri thức đã duyệt và brief.', permissions: [...read, 'Tạo bản NHÁP bài viết sau khi người vận hành chấp nhận'], everyHours: 168,
    prompt: 'Viết bản nháp Markdown (không dùng tiêu đề H1) chỉ dựa trên kho tri thức được cung cấp. Câu nào là đề xuất hoặc chưa xác minh phải ghi rõ. Liệt kê khẳng định kèm trạng thái và nguồn.',
    acceptance: 'Có nguồn cho khẳng định; không cụm từ cấm; không giá/lịch chưa duyệt.',
    output: wrap({ title: s, slug: s, category: z.enum(Object.keys(KNOWLEDGE_CATEGORIES) as [string, ...string[]]), summary: s, body: s, meta_title: s, meta_description: s, claims: z.array(z.object({ text: s, status: s, source: s })) }),
    test: (i) => {
      const t = cut(`${topicOf(i)}: gợi ý chuẩn bị hoạt động trải nghiệm`, 150);
      return { title: t, slug: slugify(t), category: 'giao-duc-trai-nghiem', summary: `Khung trước – trong – sau cho chủ đề “${cut(topicOf(i), 80)}” để thầy cô và ba mẹ cùng các em học từ thực tế.`,
        body: `## Vì sao cần chuẩn bị\n\nHoạt động trải nghiệm có giá trị khi các em biết mình sẽ quan sát điều gì và kể lại điều gì.\n\n## Trước chuyến đi\n\n- Đặt một câu hỏi để các em mang theo.\n- Thống nhất quy tắc chung và người phụ trách nhóm.\n\n## Trong chuyến đi\n\n- Quan sát, hỏi và ghi lại ít nhất ba điều.\n\n## Sau chuyến đi\n\n- Mỗi nhóm trình bày một sản phẩm nhỏ hoặc bài phản tư.\n\n> Bản nháp do chế độ kiểm thử tạo ra, cần biên tập viên rà soát trước khi dùng.`,
        meta_title: cut(t, 60), meta_description: cut(`Gợi ý chuẩn bị ${topicOf(i).toLowerCase()} theo khung trước – trong – sau cho nhà trường và gia đình.`, 160),
        claims: i.knowledge.slice(0, 2).map((k) => ({ text: 'Khung trước – trong – sau chuyến đi', status: 'đề xuất', source: `${k.source} — ${k.locator}` })) };
    } },
  { code: 'A07', name: 'Brief hình ảnh', task: 'Viết brief ảnh, mô tả thay thế và yêu cầu quyền sử dụng.', permissions: read, everyHours: 168,
    prompt: 'Viết brief hình minh họa cho bài: không dùng ảnh trẻ em nhận dạng được khi chưa có đồng ý; nêu alt text và quyền cần có.',
    acceptance: 'Có alt text và điều kiện quyền.',
    output: wrap({ image_brief: s, alt: s, rights: s }),
    test: (i) => ({ image_brief: `Minh họa phẳng chủ đề “${topicOf(i)}” theo bảng màu SataGo, không có khuôn mặt nhận dạng được.`, alt: `Minh họa ${topicOf(i)}`, rights: 'Cần ảnh tự sở hữu hoặc có giấy phép.' }) },
  { code: 'A08', name: 'Kiểm tra chất lượng', task: 'Chấm theo thang 30/20/20/20/10 và chặn lỗi cứng.', permissions: ['Đọc bài cần kiểm tra', 'Không sửa, không xuất bản'], everyHours: 24, needsArticle: true,
    prompt: 'Chấm bài: chính xác 30, thương hiệu 20, giá trị 20, riêng tư/an toàn 20, SEO/dễ đọc 10. Lỗi cứng: thiếu/sai nguồn, giá hoặc lịch chưa xác minh, dữ liệu trẻ em, ảnh chưa có quyền, cam kết an toàn hoặc thứ hạng, sao chép, đường dẫn đích sai.',
    acceptance: 'Điểm 0–100; liệt kê lỗi cứng.',
    output: wrap({ accuracy: z.number(), brand: z.number(), value: z.number(), privacy: z.number(), seo: z.number(), blockers: list, notes: list }),
    test: (i) => {
      const d = i.article!.data, issues = guardContent('article', d);
      return { accuracy: d.sources?.length ? 26 : 10, brand: issues.some((x) => x.code === 'banned_claim') ? 0 : 18, value: (d.body?.length ?? 0) > 500 ? 17 : 10, privacy: 20, seo: d.metaTitle && d.metaDescription ? 9 : 5, blockers: issues.filter((x) => x.hard).map((x) => x.message), notes: issues.filter((x) => !x.hard).map((x) => x.message) };
    } },
  { code: 'A09', name: 'Tối ưu SEO', task: 'Đề xuất thẻ tiêu đề, mô tả và liên kết nội bộ.', permissions: [...read, 'Tạo phiên bản NHÁP sau khi được chấp nhận'], everyHours: 168, needsArticle: true,
    prompt: 'Đề xuất metaTitle (≤60 ký tự), metaDescription (≤160 ký tự) và tối đa 4 liên kết nội bộ chọn từ danh sách trang đã xuất bản.',
    acceptance: 'Đúng giới hạn ký tự; chỉ liên kết trang có thật.',
    output: wrap({ meta_title: s, meta_description: s, internal_links: z.array(z.object({ path: s, anchor: s, reason: s })), recommendations: list }),
    test: (i) => {
      const d = i.article!.data;
      return { meta_title: cut(d.title, 60), meta_description: cut(d.summary ?? d.title, 160), internal_links: i.pages.filter((p) => !p.path.endsWith(`/${i.article!.slug}`)).slice(0, 3).map((p) => ({ path: p.path, anchor: p.title, reason: 'Cùng hành trình người đọc' })), recommendations: ['Trả lời câu hỏi chính ngay đoạn đầu.'] };
    } },
  { code: 'A10', name: 'Phân tích & tăng trưởng', task: 'Đọc số liệu tổng hợp, nêu nhận định và việc cần làm.', permissions: ['Chỉ đọc số liệu tổng hợp, không đọc liên hệ khách'], everyHours: 168,
    prompt: 'Từ số liệu tổng hợp được cung cấp, nêu nhận định và đề xuất cập nhật. Nếu dữ liệu trống hoặc quá ít, nói rõ là chưa đủ để kết luận.',
    acceptance: 'Mỗi nhận định gắn số liệu nguồn; không kết luận khi thiếu mẫu.',
    output: wrap({ insights: list, update_briefs: z.array(z.object({ path: s, action: s })) }),
    test: (i) => {
      const n = Object.keys(i.metrics).length;
      return { insights: [n ? `Có số liệu cho ${n} trang trong kỳ.` : 'Chưa đủ dữ liệu để kết luận.'], update_briefs: Object.keys(i.metrics).slice(0, 3).map((path) => ({ path, action: 'Rà lại nút kêu gọi và tiêu đề' })) };
    } },
];
export const agentByCode = (code: string) => AGENTS.find((a) => a.code === code);
