// Toàn bộ ngưỡng, trọng số và danh mục nghiệp vụ nằm ở đây, không rải trong mã.

export const SITE = {
  name: 'SataGo',
  descriptor: 'Du lịch giáo dục & trải nghiệm',
  slogan: 'Đi để học – Trải nghiệm để trưởng thành',
  bigIdea: 'Biến thế giới thực thành lớp học lớn',
  promise: 'Con khám phá, cha mẹ an tâm, nhà trường tin tưởng',
} as const;

/** Đơn vị vận hành SataGo (chủ dự án xác nhận 26/12/2026, theo thông tin công bố trên satarobo.vn). */
export const COMPANY = {
  legalName: 'Công ty Cổ phần Công nghệ Giáo dục Sata Robo',
  taxId: '0402301783',
  taxIssued: 'do Sở Tài chính Thành phố Đà Nẵng cấp ngày 02/10/2025',
  address: '211 Nguyễn Hữu Thọ, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam',
  phone: '0837.312.860', phoneHref: 'tel:+84837312860',
  email: 'thongtin@satarobo.vn',
} as const;

export const ROLES = {
  owner: 'Chủ quản trị', product_editor: 'Biên tập sản phẩm', content_editor: 'Biên tập nội dung',
  reviewer: 'Người duyệt', publisher: 'Người xuất bản', seo_editor: 'Biên tập SEO', seo_lead: 'Trưởng SEO',
  ai_operator: 'Vận hành AI', sales: 'Tư vấn viên', crm_manager: 'Quản lý CRM', data_steward: 'Phụ trách dữ liệu',
  analyst: 'Phân tích', asset_editor: 'Quản lý ảnh',
} as const;
export type Role = keyof typeof ROLES;

export const PERMISSIONS = {
  'dashboard.read': ['product_editor', 'content_editor', 'reviewer', 'publisher', 'seo_editor', 'seo_lead', 'ai_operator', 'sales', 'crm_manager', 'data_steward', 'analyst', 'asset_editor'],
  'catalog.read': ['product_editor', 'reviewer', 'publisher', 'seo_editor', 'seo_lead', 'analyst'],
  'catalog.edit': ['product_editor'],
  'content.read': ['content_editor', 'reviewer', 'publisher', 'seo_editor', 'seo_lead', 'analyst'],
  'content.edit': ['content_editor'],
  'entry.review': ['reviewer'],
  'entry.publish': ['publisher'],
  'seo.read': ['seo_editor', 'seo_lead', 'content_editor', 'analyst', 'publisher', 'reviewer', 'ai_operator'],
  'seo.edit': ['seo_editor', 'seo_lead'],
  'seo.approve': ['seo_lead'],
  'agent.read': ['ai_operator', 'seo_lead', 'analyst', 'content_editor'],
  'agent.operate': ['ai_operator', 'seo_lead'],
  'agent.admin': [],
  'improve.approve': [],
  'crm.read_assigned': ['sales'],
  'crm.read_all': ['crm_manager', 'data_steward'],
  'crm.update': ['sales', 'crm_manager'],
  'crm.assign': ['crm_manager'],
  'crm.export': ['crm_manager', 'data_steward'],
  'privacy.manage': ['data_steward'],
  'asset.edit': ['asset_editor', 'content_editor', 'product_editor'],
  'settings.manage': [],
  'users.manage': [],
} as const satisfies Record<string, readonly Role[]>;
export type Permission = keyof typeof PERMISSIONS;

export const GRADE_BANDS = { '1-3': 'Lớp 1–3', '4-5': 'Lớp 4–5', '6-9': 'Lớp 6–9', adult: 'Người lớn' } as const;
export const THEMES = { nature: 'Khám phá thiên nhiên', heritage: 'Văn hóa và di sản', stem: 'STEM – AI – Robotics', skills: 'Kỹ năng sống', career: 'Nghề nghiệp', teamwork: 'Gắn kết tập thể' } as const;
export const REGIONS = { 'da-nang': 'Đà Nẵng', 'tp-hcm': 'TP. Hồ Chí Minh', 'quang-ngai': 'Quảng Ngãi' } as const;
export const DURATIONS = { 'half-day': 'Nửa ngày', 'one-day': 'Một ngày', 'multi-day': 'Nhiều ngày' } as const;

export const KNOWLEDGE_CATEGORIES = {
  'giao-duc-trai-nghiem': 'Giáo dục trải nghiệm', 'cam-nang-ngoai-khoa': 'Cẩm nang ngoại khóa', 'kham-pha-thien-nhien': 'Khám phá thiên nhiên',
  'van-hoa-di-san': 'Văn hóa và di sản', 'stem-ai-robotics': 'STEM – AI – Robotics', 'trai-he-ky-nang-song': 'Trại hè và kỹ năng sống',
  'cam-nang-phu-huynh': 'Cẩm nang phụ huynh', 'an-toan-hoc-duong': 'An toàn học đường', 'diem-den-giao-duc': 'Điểm đến giáo dục',
  'xu-huong-tin-satago': 'Xu hướng và tin SataGo',
} as const;

export const CONTACT_ROLES = { school: 'Ban giám hiệu / nhà trường', parent: 'Phụ huynh', teacher: 'Giáo viên', partner: 'Đối tác', other: 'Khác' } as const;
export const PIPELINE = {
  NEW: 'Mới', CONTACTED: 'Đã liên hệ', QUALIFIED: 'Đủ điều kiện', PROPOSAL: 'Đề xuất', QUOTED: 'Đã báo giá',
  CONTRACTED: 'Đã ký', CARE: 'Chăm sóc', REPEAT: 'Quay lại', CLOSED_LOST: 'Không thành công', INVALID: 'Không hợp lệ',
} as const;
export const CHANNELS = ['organic', 'SG01', 'SG02', 'SG03', 'SG04', 'SG05', 'direct', 'other', 'unknown'] as const;

export const OPPORTUNITY_WEIGHTS = { relevance: 30, intent: 25, gap: 20, demand: 15, trend: 10 } as const;
export const QA_WEIGHTS = { accuracy: 30, brand: 20, value: 20, privacy: 20, seo: 10 } as const;
export const QA_PASS = 85;

export const LEAD_LIMITS = { perWindow: 8, windowMinutes: 10, policyVersion: 'ban-nhap-2026-12' } as const;
export const SESSION_HOURS = 12;
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export const DETECTORS = {
  windowDays: 28,
  lowCtr: { minImpressions: 200, maxCtr: 0.015 },
  nearPageOne: { minPosition: 8, maxPosition: 20, minImpressions: 100 },
  trafficDrop: { minPreviousClicks: 30, dropRatio: 0.3 },
  highConverting: { minLeads: 3, minRate: 0.02 },
  outdatedDays: 180,
  cannibal: { minImpressionsEach: 50 },
  noLeads: { minViews: 200 },
  costlyAgent: { minCostUsd: 5, maxAcceptance: 0.3, minRuns: 5 },
} as const;

export const EXPERIMENT = { minDays: 14, minImpressions: 200, minViews: 100, keepLift: 0.1, rollbackDrop: -0.05 } as const;

export const AI = {
  defaultModel: 'claude-opus-5-6',
  maxOutputTokens: 8000,
  defaultMonthlyBudgetUsd: 5,
  maxAttempts: 3,
  // USD cho 1 triệu token (bảng giá Anthropic, lưu ngày 10/12/2026 — kiểm tra lại trước khi bật thật).
  prices: { 'claude-opus-5-6': { input: 4, output: 20 }, 'claude-sonnet-5-6': { input: 2, output: 10 }, 'claude-haiku-5-5': { input: 0.1, output: 0.5 } } as Record<string, { input: number; output: number }>,
} as const;

// Cụm từ cấm trong nội dung công khai (so khớp có dấu, không phân biệt hoa thường).
export const BANNED_CLAIMS: { phrase: string; reason: string }[] = [
  { phrase: "số một", reason: "Tuyên bố “số một” chưa có bằng chứng" },
  { phrase: "số 1", reason: "Tuyên bố “số 1” chưa có bằng chứng" },
  { phrase: "duy nhất tại", reason: "Tuyên bố “duy nhất” chưa có bằng chứng" },
  { phrase: "hàng đầu", reason: "Tuyên bố “hàng đầu” chưa có bằng chứng" },
  { phrase: "an toàn tuyệt đối", reason: "Không được cam kết an toàn tuyệt đối" },
  { phrase: "cam kết top", reason: "Không cam kết thứ hạng Google" },
  { phrase: "bảo hiểm đầy đủ", reason: "Chưa có chính sách bảo hiểm được duyệt" },
  { phrase: "livestream", reason: "SataGo không có mảng Media" },
  { phrase: "dịch vụ quay phim", reason: "SataGo không có mảng Media" },
];

// Đường dẫn mà bản vá tự nâng cấp không được phép đụng tới.
export const PROTECTED_PATHS = ['lib/auth', 'lib/rbac', 'lib/crypto', 'lib/keys', 'lib/improve', 'lib/guard', 'lib/web', 'lib/telegram', 'lib/growth', 'lib/ai/cli', 'config/growth', 'worker/', 'lib/ai/runner', 'lib/ai/provider', 'lib/entries', 'lib/content-guard', 'lib/jobs', 'lib/settings', 'lib/session', 'lib/leads', 'lib/audit', 'lib/http', 'app/admin/actions', 'app/admin/export', 'app/api/', 'db/', 'config/business', 'scripts/', 'package.json', 'package-lock.json', 'next.config', 'proxy.ts', 'docker-compose', '.githooks', '.gitleaks', '.gitignore', 'vitest.config', 'tests/'];
