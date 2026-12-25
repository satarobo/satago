import { randomUUID } from 'node:crypto';
import { AppError } from './errors';

export const ok = (data: unknown, status = 200, next_cursor: string | null = null) => Response.json({ data, meta: { request_id: randomUUID(), next_cursor }, error: null }, { status });
export function fail(e: unknown) {
  const request_id = randomUUID();
  const known = e instanceof AppError;
  if (!known) console.error(request_id, e);
  const status = known ? e.status : (e as any)?.name === 'ZodError' || e instanceof SyntaxError ? 400 : 500;
  return Response.json({ data: null, meta: { request_id, next_cursor: null }, error: { code: known ? e.code : status === 400 ? 'BAD_REQUEST' : 'INTERNAL', message: known ? e.message : status === 400 ? 'Dữ liệu gửi lên không hợp lệ.' : 'Có lỗi hệ thống.', field_errors: known ? e.fieldErrors : undefined } }, { status });
}
/** Chỉ nhận JSON cùng nguồn, giới hạn dung lượng. */
export async function readJson(req: Request, max = 10_000) {
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.headers.get('host')) throw new AppError(403, 'BAD_ORIGIN', 'Nguồn gửi không hợp lệ.');
  if (!req.headers.get('content-type')?.includes('application/json')) throw new AppError(400, 'BAD_CONTENT_TYPE', 'Cần gửi JSON.');
  // Đọc từng đoạn và dừng sớm để yêu cầu khổng lồ không chiếm bộ nhớ.
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    if ((size += chunk.length) > max) throw new AppError(400, 'TOO_LARGE', 'Dữ liệu quá lớn.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
/** Lấy giá trị CUỐI (do proxy gần nhất thêm). Vẫn có thể giả khi không có proxy, nên nơi dùng còn có trần chung. */
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
