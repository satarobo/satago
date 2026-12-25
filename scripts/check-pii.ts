/** Quét tệp được Git theo dõi tìm số điện thoại / email trông giống dữ liệu thật. */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter((f) => f && !/^(package-lock\.json|public\/)/.test(f));
const hits: string[] = [];
for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
  const phone = /(?<![\w.])(?:\+84|0)[35789](?:[ .]?\d){8}(?![\w.])/.test(line.replaceAll('0900000000', ''));
  const email = [...line.matchAll(/[\w.+-]+@((?:[\w-]+\.)+[a-z]{2,})/gi)].some((m) => !/(example\.(test|com|org)|satago\.local)$/.test(m[1]));
  if (phone || email) hits.push(`${f}:${i + 1} ${phone ? 'số điện thoại' : 'email'}`);
});
console.log(hits.length ? hits.join('\n') : `Không thấy số điện thoại/email thật trong ${files.length} tệp.`);
process.exitCode = hits.length ? 1 : 0;
