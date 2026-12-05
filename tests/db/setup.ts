import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

/** Imita o mínimo do Supabase (auth, storage e papéis) para testar o schema sem Docker. */
const SUPABASE_SHIM = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
`;

export const KEY = 'chave-de-teste-bem-comprida-123456';

/** Monta o banco uma vez; cada teste parte de uma cópia limpa, o que é bem mais rápido. */
async function buildTemplate() {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  await db.exec(readFileSync('supabase/schema.sql', 'utf8'));
  await db.exec(readFileSync('supabase/002-comentarios.sql', 'utf8'));
  await db.exec(readFileSync('supabase/seed.example.sql', 'utf8'));
  await db.query(`update settings set invite_key_hash = encode(sha256(convert_to($1, 'UTF8')), 'hex')`, [KEY]);
  const dump = await db.dumpDataDir('none');
  await db.close();
  return dump;
}

let template: ReturnType<typeof buildTemplate> | undefined;

export async function createDb() {
  const db = new PGlite({ loadDataDir: await (template ??= buildTemplate()) });
  await db.waitReady;

  /** Executa como um navegador com a sessão indicada. */
  function session(uid: string | null = randomUUID(), aal = 'aal1') {
    const run = async <T = any>(sql: string, params: unknown[] = []) => {
      const claims = uid ? JSON.stringify({ sub: uid, aal }) : '';
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
      await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
      try {
        return await db.query<T>(sql, params);
      } finally {
        await db.exec('reset role');
      }
    };
    const rows = async <T = any>(sql: string, params: unknown[] = []) => (await run<T>(sql, params)).rows;
    const value = async <T = any>(sql: string, params: unknown[] = []) =>
      Object.values((await rows<Record<string, T>>(sql, params))[0])[0] as T;
    return { uid, run, rows, value };
  }

  async function guest(name = 'Bia') {
    const s = session();
    const token = await s.value<string>(`select register_guest($1, $2, $3, 3)`, [KEY, name, `${name}@exemplo.com`]);
    const id = await s.value<string>(`select current_guest_id()`);
    return { ...s, token, id };
  }

  /** Cria a conta administradora como o README orienta (feito pelo dono do banco). */
  async function admin(aal = 'aal2') {
    const uid = randomUUID();
    const { rows } = await db.query<{ id: string }>(`insert into guests (name, avatar) values ('Aniversariante', 0) returning id`);
    await db.query(`insert into admins (auth_uid, guest_id) values ($1, $2)`, [uid, rows[0].id]);
    return { ...session(uid, aal), id: rows[0].id };
  }

  /** Congela o relógio do banco, só nos testes. */
  const setNow = (iso: string) =>
    db.exec(`create or replace function app_now() returns timestamptz language sql stable as $$ select '${iso}'::timestamptz $$`);

  return { db, session, guest, admin, setNow };
}
