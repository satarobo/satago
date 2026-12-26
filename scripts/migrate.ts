import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { closeDb, connectionOptions, databaseUrl, db } from '../db/client';

export async function ensureDatabase() {
  const url = new URL(databaseUrl());
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error('Tên cơ sở dữ liệu không hợp lệ');
  if (name === 'postgres') return; // cơ sở dữ liệu có sẵn (Supabase)
  url.pathname = '/postgres';
  const admin = postgres(url.toString(), { ...connectionOptions(url.toString()), max: 1 });
  const found = await admin`select 1 from pg_database where datname = ${name}`;
  if (!found.length) await admin.unsafe(`create database ${name}`);
  await admin.end();
}

export async function runMigrations() {
  await ensureDatabase();
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../db/migrations', import.meta.url)) });
  await lockPublicRoles();
}

/** Supabase tự cấp quyền bảng cho vai trò công khai của Data API. Web không dùng API đó nên thu hồi, để lỡ bật lên cũng không lộ dữ liệu khách. */
async function lockPublicRoles() {
  await db.execute(sql`do $$ declare r text; begin
    for r in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
    end loop;
  end $$`);
}

if (process.argv[1]?.endsWith('migrate.ts')) {
  await runMigrations();
  console.log('Đã áp dụng migration.');
  await closeDb();
}
