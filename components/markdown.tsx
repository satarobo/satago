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
  const blocks = (source ?? '').replace(/\r\n/g, '\n').replace(/^(#{1,3} .*)$/gm, '\n$1\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="prose-s">
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        const h = block.match(/^(#{1,3}) (.*)$/);
        if (h) return h[1].length === 3 ? <h3 key={i}>{inline(h[2])}</h3> : <h2 key={i} id={slugify(h[2])}>{inline(h[2])}</h2>;
        if (lines.every((l) => /^- /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        if (lines.every((l) => /^\d+\. /.test(l))) return <ol key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\d+\. /, ''))}</li>)}</ol>;
        if (lines.every((l) => l.startsWith('>'))) return <blockquote key={i}>{inline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}</blockquote>;
        return <p key={i}>{inline(lines.join(' '))}</p>;
      })}
    </div>
  );
}
