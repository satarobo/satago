import Link from 'next/link';
import type { ReactNode } from 'react';
import { slugify } from '@/lib/text';

/** Markdown tối giản dựng thành phần tử React: không bao giờ chèn HTML thô nên không có XSS. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={k++}>{m[1]}</strong>);
    else if (/^\/(?!\/)[^\\]*$/.test(m[3])) out.push(<Link key={k++} href={m[3]} data-event="internal_link_click">{m[2]}</Link>);
    else if (/^https:\/\//.test(m[3])) out.push(<a key={k++} href={m[3]} rel="noopener nofollow" target="_blank">{m[2]}</a>);
    else out.push(m[2]);
    last = re.lastIndex;
  }
  out.push(text.slice(last));
  return out;
}

export const headings = (md: string) => md.split('\n').filter((l) => l.startsWith('## ')).map((l) => ({ text: l.slice(3).trim(), id: slugify(l.slice(3)) }));

export function Markdown({ source }: { source: string }) {
  // Tách khối khi đổi kiểu dòng, để danh sách/bảng viết liền đoạn văn vẫn dựng đúng.
  const type = (l: string) => (/^#{1,3} /.test(l) ? 'h' : /^- /.test(l) ? 'ul' : /^\d+\. /.test(l) ? 'ol' : /^\|/.test(l) ? 'table' : /^>/.test(l) ? 'quote' : 'p');
  const blocks: string[] = [];
  let prev = '';
  for (const line of (source ?? '').replace(/\r\n/g, '\n').split('\n')) {
    const t = line.trim() ? type(line.trim()) : '';
    if (t && (t !== prev || t === 'h')) blocks.push(line.trim());
    else if (t) blocks[blocks.length - 1] += `\n${line.trim()}`;
    prev = t;
  }
  const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  return (
    <div className="prose-s">
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        const h = block.match(/^(#{1,3}) (.*)$/);
        if (h) return h[1].length === 3 ? <h3 key={i}>{inline(h[2])}</h3> : <h2 key={i} id={slugify(h[2])}>{inline(h[2])}</h2>;
        if (lines.length > 1 && lines.every((l) => l.startsWith('|'))) {
          const [head, ...rows] = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells);
          return <div key={i} className="scroll-x my-4"><table className="table"><thead><tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>;
        }
        if (lines.every((l) => /^- /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        if (lines.every((l) => /^\d+\. /.test(l))) return <ol key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\d+\. /, ''))}</li>)}</ol>;
        if (lines.every((l) => l.startsWith('>'))) return <blockquote key={i}>{inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</blockquote>;
        return <p key={i}>{inline(lines.join(' '))}</p>;
      })}
    </div>
  );
}
