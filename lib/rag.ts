import { eq, sql } from 'drizzle-orm';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db } from '@/db/client';
import { kbChunks } from '@/db/schema';
import { normalize } from './text';

export function chunkMarkdown(source: string, text: string, max = 1400) {
  const out: { source: string; locator: string; content: string }[] = [];
  let heading = source, buffer = '';
  const flush = () => { if (buffer.trim().length > 40) out.push({ source, locator: heading, content: buffer.trim() }); buffer = ''; };
  for (const line of text.split('\n')) {
    if (/^#{1,4}\s/.test(line)) { flush(); heading = line.replace(/^#+\s*/, ''); continue; }
    if (buffer.length + line.length > max) flush();
    buffer += line + '\n';
  }
  flush();
  return out;
}

export async function ingestKnowledge(dir = join(process.cwd(), 'knowledge', 'dna')) {
  let count = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const source = file.replace(/\.md$/, '');
    const chunks = chunkMarkdown(source, readFileSync(join(dir, file), 'utf8'));
    await db.delete(kbChunks).where(eq(kbChunks.source, source));
    if (chunks.length) await db.insert(kbChunks).values(chunks.map((c) => ({ ...c, normalized: normalize(`${c.locator} ${c.content}`) })));
    count += chunks.length;
  }
  return count;
}

export async function searchKnowledge(query: string, limit = 6) {
  const words = [...new Set(normalize(query).split(/[^a-z0-9]+/).filter((w) => w.length > 1))].slice(0, 24);
  if (!words.length) return [];
  const q = words.join(' | ');
  return db.select({ source: kbChunks.source, locator: kbChunks.locator, content: kbChunks.content }).from(kbChunks)
    .where(sql`to_tsvector('simple', ${kbChunks.normalized}) @@ to_tsquery('simple', ${q})`)
    .orderBy(sql`ts_rank(to_tsvector('simple', ${kbChunks.normalized}), to_tsquery('simple', ${q})) desc`).limit(limit);
}
export async function addLesson(source: string, text: string) {
  await db.insert(kbChunks).values({ source, locator: 'Bài học từ thử nghiệm', content: text, normalized: normalize(text) });
}
