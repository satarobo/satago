import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from '@/components/markdown';

describe('Markdown không thực thi mã độc', () => {
  const html = (source: string) => renderToStaticMarkup(createElement(Markdown, { source }));
  it('HTML thô hiện thành chữ; liên kết javascript:, data:, // bị bỏ', () => {
    const out = html('<script>alert(1)</script> <img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) [b](data:text/html,x) [c](//xau.example) [d](/\\xau.example)');
    expect(out).not.toMatch(/<script|<img|href="(javascript|data):|href="\/\/|xau\.example/i);
  });
  it('mục lục khớp id tiêu đề', () => { expect(html('## Trước chuyến đi')).toContain('id="truoc-chuyen-di"'); });
});
