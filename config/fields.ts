import { DURATIONS, GRADE_BANDS, KNOWLEDGE_CATEGORIES, REGIONS, THEMES } from './business';

export type Field = {
  name: string; label: string; type: 'text' | 'textarea' | 'markdown' | 'lines' | 'multi' | 'select' | 'bool' | 'number' | 'pairs';
  options?: Record<string, string>; required?: boolean; help?: string; pair?: [string, string]; max?: number;
};
export type KindSpec = { label: string; area: 'catalog' | 'content'; namespace: string; path: (slug: string) => string; steps: string[]; fields: Field[] };

const title: Field = { name: 'title', label: 'Tiêu đề', type: 'text', required: true, max: 160 };
const summary: Field = { name: 'summary', label: 'Tóm tắt', type: 'textarea', required: true, max: 400 };
const meta: Field[] = [
  { name: 'metaTitle', label: 'Thẻ tiêu đề (SEO)', type: 'text', max: 70 },
  { name: 'metaDescription', label: 'Thẻ mô tả (SEO)', type: 'textarea', max: 170 },
];
const catalogSteps = ['draft', 'review', 'approved', 'published'];
const contentSteps = ['draft', 'fact_check', 'privacy_check', 'brand_qa', 'seo_qa', 'review', 'approved', 'published'];

export const KINDS = {
  category: { label: 'Danh mục', area: 'catalog', namespace: 'program', path: (s) => `/chuong-trinh/${s}`, steps: catalogSteps,
    fields: [title, summary, { name: 'body', label: 'Giới thiệu', type: 'markdown' }, ...meta] },
  program: { label: 'Chương trình', area: 'catalog', namespace: 'program', path: (s) => `/chuong-trinh/${s}`, steps: catalogSteps,
    fields: [title, { name: 'code', label: 'Mã', type: 'text' }, { name: 'category', label: 'Slug danh mục', type: 'text', required: true }, summary,
      { name: 'body', label: 'Tổng quan', type: 'markdown', required: true },
      { name: 'gradeBands', label: 'Khối lớp', type: 'multi', options: GRADE_BANDS }, { name: 'themes', label: 'Chủ đề', type: 'multi', options: THEMES },
      { name: 'regions', label: 'Khu vực', type: 'multi', options: REGIONS }, { name: 'duration', label: 'Thời lượng', type: 'select', options: DURATIONS },
      { name: 'objectives', label: 'Mục tiêu học tập (mỗi dòng một ý)', type: 'lines' }, { name: 'itinerary', label: 'Lịch trình', type: 'pairs', pair: ['Thời điểm', 'Hoạt động'] },
      { name: 'conditions', label: 'Điều kiện tham gia', type: 'markdown' }, { name: 'faqs', label: 'Câu hỏi thường gặp', type: 'pairs', pair: ['Câu hỏi', 'Trả lời'] },
      { name: 'destinations', label: 'Slug điểm đến (mỗi dòng một)', type: 'lines' }, { name: 'priceAmount', label: 'Giá đã duyệt (đồng)', type: 'number', help: 'Để trống = “Yêu cầu báo giá”.' },
      { name: 'priceApproved', label: 'Giá đã được Tài chính duyệt', type: 'bool' }, { name: 'featured', label: 'Nổi bật trên trang chủ', type: 'bool' },
      { name: 'imageId', label: 'Mã ảnh (từ thư viện)', type: 'text' }, ...meta] },
  destination: { label: 'Điểm đến', area: 'catalog', namespace: 'destination', path: (s) => `/diem-den/${s}`, steps: catalogSteps,
    fields: [title, summary, { name: 'region', label: 'Khu vực', type: 'select', options: REGIONS, required: true },
      { name: 'themes', label: 'Chủ đề', type: 'multi', options: THEMES }, { name: 'gradeBands', label: 'Khối lớp', type: 'multi', options: GRADE_BANDS },
      { name: 'body', label: 'Tổng quan', type: 'markdown', required: true }, { name: 'highlights', label: 'Điểm nổi bật (mỗi dòng một ý)', type: 'lines' },
      { name: 'safety', label: 'Lưu ý an toàn', type: 'markdown' },
      { name: 'access', label: 'Thông tin tiếp cận', type: 'markdown' }, { name: 'reviewedAt', label: 'Ngày rà soát gần nhất (dd/mm/yyyy)', type: 'text' }, { name: 'verified', label: 'Đã xác minh thực địa', type: 'bool' },
      { name: 'verifiedSource', label: 'Nguồn xác minh', type: 'text' }, { name: 'featured', label: 'Nổi bật trên trang chủ', type: 'bool' }, { name: 'imageId', label: 'Mã ảnh (từ thư viện)', type: 'text' }, ...meta] },
  topic: { label: 'Cụm chủ đề', area: 'content', namespace: 'knowledge', path: (s) => `/kien-thuc/${s}`, steps: contentSteps,
    fields: [title, { name: 'category', label: 'Chuyên mục', type: 'select', options: KNOWLEDGE_CATEGORIES, required: true }, summary, { name: 'body', label: 'Giới thiệu', type: 'markdown', required: true }, ...meta] },
  article: { label: 'Bài viết', area: 'content', namespace: 'knowledge', path: (s) => `/kien-thuc/${s}`, steps: contentSteps,
    fields: [title, { name: 'category', label: 'Chuyên mục', type: 'select', options: KNOWLEDGE_CATEGORIES, required: true }, { name: 'topic', label: 'Slug cụm chủ đề', type: 'text' }, summary,
      { name: 'quickAnswer', label: 'Trả lời nhanh (40–70 từ)', type: 'textarea' }, { name: 'body', label: 'Nội dung (Markdown)', type: 'markdown', required: true },
      { name: 'faq', label: 'Câu hỏi thường gặp', type: 'pairs', pair: ['Câu hỏi', 'Trả lời'] }, { name: 'sources', label: 'Nguồn tham khảo', type: 'pairs', pair: ['Tên nguồn', 'Đường dẫn hoặc vị trí'], required: true },
      { name: 'reviewerName', label: 'Người kiểm duyệt', type: 'text', required: true }, { name: 'keyword', label: 'Từ khóa chính', type: 'text' },
      { name: 'ctaLabel', label: 'Nhãn nút kêu gọi', type: 'text' }, { name: 'ctaHref', label: 'Đường dẫn nút (nội bộ)', type: 'text' },
      { name: 'related', label: 'Slug bài liên quan (mỗi dòng một)', type: 'lines' }, { name: 'imageId', label: 'Mã ảnh (từ thư viện)', type: 'text' }, { name: 'imageId2', label: 'Mã ảnh giữa bài (không bắt buộc)', type: 'text' }, ...meta] },
  faq: { label: 'Hỏi đáp', area: 'content', namespace: 'faq', path: () => '/hoi-dap', steps: contentSteps,
    fields: [{ ...title, label: 'Câu hỏi' }, { name: 'group', label: 'Nhóm', type: 'text' }, { name: 'body', label: 'Trả lời', type: 'markdown', required: true }] },
  page: { label: 'Trang tĩnh', area: 'content', namespace: 'page', path: (s) => `/${s}`, steps: contentSteps, fields: [title, summary, { name: 'body', label: 'Nội dung', type: 'markdown', required: true }, ...meta] },
  landing: { label: 'Trang đích', area: 'content', namespace: 'landing', path: (s) => `/${s}`, steps: contentSteps,
    fields: [title, summary, { name: 'ctaLabel', label: 'Nhãn nút kêu gọi', type: 'text', required: true },
      { name: 'needs', label: 'Điều SataGo tập trung', type: 'pairs', pair: ['Ý chính', 'Diễn giải'], required: true },
      { name: 'stepsTitle', label: 'Tên khối thứ hai', type: 'text' }, { name: 'steps', label: 'Nội dung khối thứ hai', type: 'pairs', pair: ['Mục', 'Diễn giải'] },
      { name: 'programs', label: 'Slug chương trình giới thiệu (mỗi dòng một)', type: 'lines' }, ...meta] },
  job: { label: 'Tin tuyển dụng', area: 'content', namespace: 'job', path: (s) => `/tuyen-dung/${s}`, steps: contentSteps,
    fields: [title, summary, { name: 'body', label: 'Mô tả công việc', type: 'markdown', required: true }, { name: 'location', label: 'Địa điểm', type: 'text' }, { name: 'deadline', label: 'Hạn nộp (dd/mm/yyyy)', type: 'text' }] },
  policy: { label: 'Chính sách', area: 'content', namespace: 'policy', path: (s) => `/chinh-sach/${s}`, steps: contentSteps,
    fields: [title, summary, { name: 'body', label: 'Nội dung', type: 'markdown', required: true }, { name: 'policyVersion', label: 'Phiên bản chính sách', type: 'text', required: true }] },
} satisfies Record<string, KindSpec>;
export type Kind = keyof typeof KINDS;
export const kindSpec = (kind: string): KindSpec => (KINDS as Record<string, KindSpec>)[kind];

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Nháp', fact_check: 'Kiểm tra dữ kiện', privacy_check: 'Kiểm tra riêng tư', brand_qa: 'Kiểm tra thương hiệu', seo_qa: 'Kiểm tra SEO',
  review: 'Chờ duyệt', approved: 'Đã duyệt', scheduled: 'Hẹn giờ', published: 'Đã xuất bản', hold: 'Tạm giữ',
};
