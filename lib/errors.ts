export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public fieldErrors?: Record<string, string>) { super(message); }
}
export const forbidden = (m = 'Bạn không có quyền thực hiện thao tác này.') => new AppError(403, 'FORBIDDEN', m);
export const notFound = (m = 'Không tìm thấy dữ liệu.') => new AppError(404, 'NOT_FOUND', m);
export const conflict = (m: string) => new AppError(409, 'CONFLICT', m);
export const invalid = (m: string, fields?: Record<string, string>) => new AppError(422, 'INVALID', m, fields);
export const isUniqueViolation = (e: unknown) => (e as any)?.code === '23505' || (e as any)?.cause?.code === '23505';
