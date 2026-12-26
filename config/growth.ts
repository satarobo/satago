// Ngưỡng và danh mục của hệ agent tăng trưởng. Giờ theo Việt Nam (UTC+7).
export const GROWTH = {
  utcOffsetHours: 7,
  /** Ảnh minh họa: trần mỗi ngày, bề rộng, chất lượng WebP, thời gian chờ. */
  images: { perDay: 40, width: 1600, quality: 80, timeoutMs: 300_000 },
  /** Pop-up quà tặng: cuộn tới tỉ lệ này hoặc sau số giây này; đóng thì nghỉ từng này ngày. */
  popup: { scrollRatio: 0.4, delaySeconds: 30, snoozeDays: 7 },
  /** Khung đăng sáng, chiều, tối (mặc định, chưa phải số đo; đổi ở đây). */
  slots: ['07:30', '14:00', '20:00'],
  /** Giờ bắt đầu chuẩn bị bài trong ngày, R&D từ khoá, spy đối thủ. */
  writeFrom: '04:00', researchAt: '03:00',
  reportTimes: ['07:00', '21:00'],
  articlesPerDay: 3, maxAttemptsPerDay: 6,
  minScore: 85, maxRevisions: 2,
  minSources: 2, minWords: 700, shingle: 6, maxSimilarity: 0.03, duplicateTitle: 0.6,
  learnEvery: 3, maxLessons: 8, maxExtraCriteria: 6,
  /** Trần số lượt gọi Claude Code mỗi ngày, để không ăn hết hạn mức gói. */
  cliDailyCalls: 60,
  bannedExtra: ['top 1', 'số 1 việt nam', 'đảm bảo lên top', 'cam kết an toàn tuyệt đối', 'an toàn 100%', '100% an toàn', 'viral', 'độc quyền'],
  industry: ['trải nghiệm', 'ngoại khóa', 'ngoại khoá', 'học sinh', 'giáo dục', 'trại hè', 'dã ngoại', 'tham quan', 'du lịch', 'kỹ năng sống', 'stem', 'robot', 'bảo tàng', 'di sản', 'nông trại', 'hướng nghiệp', 'mầm non', 'tiểu học', 'thcs', 'nhà trường', 'phụ huynh', 'trẻ', 'con'],
  productTerms: ['tour', 'chương trình', 'trại hè', 'báo giá', 'giá', 'đăng ký', 'dịch vụ', 'công ty'],
  industryTerms: ['giáo dục trải nghiệm', 'ngoại khóa', 'ngoại khoá', 'hoạt động trải nghiệm', 'stem', 'kỹ năng sống', 'hướng nghiệp', 'an toàn học đường'],
  regions: ['Đà Nẵng', 'TP.HCM', 'Quảng Ngãi', 'Huế', 'Quảng Nam', 'Hội An'],
  geoBases: ['trải nghiệm cho học sinh', 'trại hè cho trẻ', 'tham quan ngoại khóa'],
  suggestPerDay: 12, newKeywordsPerDay: 80, trendHours: 72,
  trendFeeds: ['https://trends.google.com/trending/rss?geo=VN', 'https://vnexpress.net/rss/giao-duc.rss', 'https://vnexpress.net/rss/du-lich.rss', 'https://tuoitre.vn/rss/giao-duc.rss', 'https://tuoitre.vn/rss/du-lich.rss'],
  /** Không coi là đối thủ (mạng xã hội, báo, danh bạ, sàn). */
  notCompetitors: ['facebook.com', 'youtube.com', 'tiktok.com', 'wikipedia.org', 'google.com', 'zalo.me', 'vnexpress.net', 'tuoitre.vn', 'thanhnien.vn', 'dantri.com.vn', 'vietnamnet.vn', 'yellowpages.vn', 'trangvangvietnam.com', 'linkedin.com', 'medium.com', 'scribd.com', 'studocu.com', 'thuvienphapluat.vn', 'luatvietnam.vn'],
  maxCompetitors: 10, competitorPages: 300, decodePages: 5,
} as const;
