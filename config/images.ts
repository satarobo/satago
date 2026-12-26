/** Ảnh dựng sẵn trong public/img (tạo bằng AI, chỉ để minh họa, không phải ảnh chuyến đi thật). */
export const ENTRY_IMAGES: Record<string, string> = {
  'ngoai-khoa-hoc-duong': 'cat-ngoai-khoa', 'stem-robotics': 'cat-stem', 'trai-he-ky-nang': 'cat-trai-he', 'tour-giao-vien': 'cat-giao-vien', 'su-kien-giao-duc': 'cat-su-kien',
  'nong-trai-xanh': 'prog-nong-trai', 'lang-nghe-dia-phuong': 'prog-lang-nghe', 'bao-tang-di-san': 'prog-bao-tang', 'robot-va-nong-nghiep': 'prog-robot-nong-nghiep',
  'cong-nghe-trong-doi-song': 'prog-cong-nghe', 'kham-pha-tu-lap': 'prog-tu-lap', 'tour-giao-vien-gan-ket': 'prog-gan-ket', 'ngay-hoi-kham-pha': 'prog-ngay-hoi',
  'nong-trai-mau': 'dest-nong-trai', 'lang-nghe-mau': 'dest-lang-nghe', 'khong-gian-stem-mau': 'dest-stem',
};
/** Bìa dự phòng theo chuyên mục kiến thức khi bài chưa có ảnh riêng. */
export const CATEGORY_IMAGES: Record<string, string> = {
  'giao-duc-trai-nghiem': 'prog-nong-trai', 'cam-nang-ngoai-khoa': 'cat-ngoai-khoa', 'kham-pha-thien-nhien': 'cta', 'van-hoa-di-san': 'prog-bao-tang',
  'stem-ai-robotics': 'cat-stem', 'trai-he-ky-nang-song': 'cat-trai-he', 'cam-nang-phu-huynh': 'aud-phu-huynh', 'an-toan-hoc-duong': 'aud-an-toan',
  'diem-den-giao-duc': 'home-hero', 'xu-huong-tin-satago': 'aud-ve-satago',
};
/** Ảnh đầu trang theo trang (khóa là slug hoặc tên trang). */
export const PAGE_IMAGES: Record<string, string> = {
  'nha-truong': 'aud-nha-truong', 'phu-huynh': 'aud-phu-huynh', 'an-toan-hoc-duong': 'aud-an-toan', 've-satago': 'aud-ve-satago', 'hop-tac': 'aud-hop-tac',
  'lien-he': 'aud-lien-he', 'tu-van': 'aud-tu-van', guidego: 'guidego', 'chuong-trinh': 'cat-ngoai-khoa', 'diem-den': 'dest-stem',
};
/** Ảnh bìa của một mục: ảnh trong thư viện, rồi ảnh dựng sẵn theo slug, rồi theo chuyên mục. */
export function coverSrc(slug: string, data: { imageId?: unknown; category?: unknown }): string | null {
  if (data.imageId) return `/api/media/${data.imageId}`;
  const name = ENTRY_IMAGES[slug] ?? CATEGORY_IMAGES[String(data.category)];
  return name ? staticImage(name) : null;
}
export const staticImage = (name: string) => `/img/${name}.webp`;
