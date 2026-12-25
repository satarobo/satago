import { BANNED_CLAIMS } from '@/config/business';
import { kindSpec } from '@/config/fields';

export type Issue = { code: string; message: string; hard: boolean };

export const flatten = (v: unknown): string =>
  typeof v === 'string' ? v : Array.isArray(v) ? v.map(flatten).join('\n') : v && typeof v === 'object' ? Object.values(v).map(flatten).join('\n') : '';

/** Kiểm tra cứng trước khi xuất bản: cụm từ cấm, thiếu trường, nguồn, giá chưa duyệt, liên kết ngoài luồng. */
export function guardContent(kind: string, data: Record<string, any>): Issue[] {
  const issues: Issue[] = [];
  const add = (code: string, message: string, hard = true) => issues.push({ code, message, hard });
  for (const f of kindSpec(kind).fields) {
    const v = data[f.name];
    if (f.required && (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length))) add('missing', `Thiếu “${f.label}”.`);
    if (f.max && typeof v === 'string' && v.length > f.max) add('too_long', `“${f.label}” dài quá ${f.max} ký tự.`, false);
  }
  const text = ` ${flatten(data).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ')} `;
  for (const b of BANNED_CLAIMS) if (text.includes(` ${b.phrase} `)) add('banned_claim', b.reason);
  if (data.priceAmount && !data.priceApproved) add('unapproved_price', 'Giá chưa được Tài chính duyệt.');
  if (data.ctaHref && !/^\/(?!\/)[^\\]*$/.test(data.ctaHref)) add('bad_cta', 'Đường dẫn nút phải là đường dẫn nội bộ bắt đầu bằng “/”.');
  if (kind === 'destination' && data.verified && !data.verifiedSource) add('unverified', 'Đánh dấu đã xác minh nhưng thiếu nguồn xác minh.');
  if (kind === 'destination' && !data.verified) add('unverified_hidden', 'Chưa xác minh thực địa: điểm đến thật sẽ không hiển thị công khai.', false);
  return issues;
}
