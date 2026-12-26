import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_CATEGORIES } from '@/config/business';
import { CATEGORY_IMAGES, coverSrc, ENTRY_IMAGES, PAGE_IMAGES, staticImage } from '@/config/images';

describe('ảnh dựng sẵn', () => {
  it('mọi ảnh được khai báo đều có tệp', () => {
    const names = [...Object.values(ENTRY_IMAGES), ...Object.values(CATEGORY_IMAGES), ...Object.values(PAGE_IMAGES), 'home-hero', 'cta'];
    expect(names.filter((n) => !existsSync(`public${staticImage(n)}`))).toEqual([]);
  });
  it('mọi chuyên mục kiến thức có bìa dự phòng, ảnh riêng được ưu tiên', () => {
    expect(Object.keys(KNOWLEDGE_CATEGORIES).filter((k) => !CATEGORY_IMAGES[k])).toEqual([]);
    expect(coverSrc('x', { imageId: 'abc', category: 'stem-ai-robotics' })).toBe('/api/media/abc');
    expect(coverSrc('khong-co', {})).toBeNull();
  });
});
