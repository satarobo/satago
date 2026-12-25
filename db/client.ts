import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export const databaseUrl = () => process.env.DATABASE_URL ?? 'postgres://satago@127.0.0.1:5436/satago';

type Holder = { sql?: ReturnType<typeof postgres>; db?: PostgresJsDatabase<typeof schema> };
const holder = globalThis as unknown as { __satago?: Holder };
const h: Holder = (holder.__satago ??= {});

function connect() {
  h.sql ??= postgres(databaseUrl(), { max: 8, onnotice: () => {} });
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
