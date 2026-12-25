// RLS policy tests. Runs the real migrations on PGlite (Postgres compiled to WASM),
// after a stub that mimics what Supabase provides: anon/authenticated roles,
// default table grants to those roles, auth.users and auth.uid() read from the JWT claims.
// No network, no remote database.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.resolve(__dirname, '../migrations');
const ADMIN = '00000000-0000-0000-0000-00000000000a';
const USER = '00000000-0000-0000-0000-00000000000b';

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true)::json->>'sub', '')::uuid
  $$;
  grant execute on function auth.uid() to anon, authenticated;
  -- Supabase grants table privileges to API roles by default; RLS is what protects rows.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

let db: PGlite;

async function as<T>(role: 'anon' | 'authenticated', sub: string | null, sql: string, params: unknown[] = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify(sub ? { sub, role } : { role }),
  ]);
  await db.exec(`set role ${role}`);
  try {
    return await db.query<T>(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

const anon = <T>(sql: string, p?: unknown[]) => as<T>('anon', null, sql, p);
const user = <T>(sql: string, p?: unknown[]) => as<T>('authenticated', USER, sql, p);
const admin = <T>(sql: string, p?: unknown[]) => as<T>('authenticated', ADMIN, sql, p);

const insertSql = `insert into public.products (id, name, price, category) values ($1, 'x', 1, 'c')`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const f of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  }
  // Seed as the owner (migrations/dashboard role), which bypasses RLS.
  await db.query(`insert into auth.users (id) values ($1), ($2)`, [ADMIN, USER]);
  await db.query(`insert into public.admin_users (user_id) values ($1)`, [ADMIN]);
  await db.exec(`insert into public.products (id, name, price, category) values ('seed', 'Seed', 1, 'c')`);
});

describe('RLS is enabled on every public table', () => {
  it('has no public table without RLS', async () => {
    const r = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(r.rows).toEqual([]);
  });
});

describe('products', () => {
  it('anon and signed-in users can read (public storefront)', async () => {
    expect((await anon(`select id from public.products`)).rows.length).toBeGreaterThan(0);
    expect((await user(`select id from public.products`)).rows.length).toBeGreaterThan(0);
  });

  it('anon cannot insert, update or delete', async () => {
    await expect(anon(insertSql, ['a1'])).rejects.toThrow(/row-level security/);
    expect((await anon(`update public.products set name = 'hacked' where id = 'seed'`)).affectedRows).toBe(0);
    expect((await anon(`delete from public.products where id = 'seed'`)).affectedRows).toBe(0);
  });

  it('a signed-in non-admin cannot insert, update or delete', async () => {
    await expect(user(insertSql, ['u1'])).rejects.toThrow(/row-level security/);
    expect((await user(`update public.products set name = 'hacked' where id = 'seed'`)).affectedRows).toBe(0);
    expect((await user(`delete from public.products where id = 'seed'`)).affectedRows).toBe(0);
  });

  it('an admin can insert, update and delete', async () => {
    await admin(insertSql, ['ad1']);
    expect((await admin(`update public.products set name = 'ok' where id = 'ad1'`)).affectedRows).toBe(1);
    expect((await admin(`delete from public.products where id = 'ad1'`)).affectedRows).toBe(1);
  });

  it('seed row is untouched by the non-admin attempts', async () => {
    const r = await db.query<{ name: string }>(`select name from public.products where id = 'seed'`);
    expect(r.rows[0].name).toBe('Seed');
  });
});

describe('admin role', () => {
  it('is_admin() reflects the database, per caller', async () => {
    expect((await anon<{ v: boolean }>(`select public.is_admin() as v`)).rows[0].v).toBe(false);
    expect((await user<{ v: boolean }>(`select public.is_admin() as v`)).rows[0].v).toBe(false);
    expect((await admin<{ v: boolean }>(`select public.is_admin() as v`)).rows[0].v).toBe(true);
  });

  it('API roles cannot read or write admin_users (no self-promotion)', async () => {
    await expect(anon(`select * from public.admin_users`)).rejects.toThrow(/permission denied/);
    await expect(user(`select * from public.admin_users`)).rejects.toThrow(/permission denied/);
    await expect(user(`insert into public.admin_users (user_id) values ($1)`, [USER])).rejects.toThrow(
      /permission denied/,
    );
    expect((await user<{ v: boolean }>(`select public.is_admin() as v`)).rows[0].v).toBe(false);
  });
});
