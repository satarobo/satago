import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export const databaseUrl = () => process.env.DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago';

/** Supabase bắt buộc mã hoá; cổng 6543 gộp kết nối theo giao dịch nên không dùng được
 * prepared statement, và phải gửi từng câu một: gửi dồn (mặc định của thư viện) làm kết nối treo tới khi hết giờ. */
export function connectionOptions(url: string) {
  const { hostname, port } = new URL(url), hosted = /\.supabase\.(com|co)$/.test(hostname);
  return { max: process.env.VERCEL ? 4 : 8, onnotice: () => {}, ...(hosted ? { ssl: 'require' as const, idle_timeout: 20 } : {}), ...(port === '6543' ? { prepare: false, max_pipeline: 1 } : {}) };
}

type Holder = { sql?: ReturnType<typeof postgres>; db?: PostgresJsDatabase<typeof schema> };
const holder = globalThis as unknown as { __satago?: Holder };
const h: Holder = (holder.__satago ??= {});

function connect() {
  h.sql ??= postgres(databaseUrl(), connectionOptions(databaseUrl()));
  h.db ??= drizzle(h.sql, { schema });
  return h.db;
}

/** Kết nối lười: chỉ mở khi truy vấn đầu tiên, để build không cần cơ sở dữ liệu. */
export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
  get: (_t, prop) => {
    const real = connect() as any;
    const value = real[prop];
    return typeof value === 'function' ? value.bind(real) : value;
  },
});

export async function closeDb() {
  await h.sql?.end({ timeout: 5 });
  h.sql = undefined;
  h.db = undefined;
}

/** Một kết nối giữ riêng (dùng cho khoá chỉ-một-tiến-trình). */
export async function reserveConnection() {
  connect();
  return h.sql!.reserve();
}
