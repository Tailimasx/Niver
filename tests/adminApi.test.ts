// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import * as admin from '../src/lib/adminApi';

// troca só a fronteira com a rede: o cliente do Supabase
const fake = vi.hoisted(() => ({
  user: null as { id: string; is_anonymous?: boolean } | null,
  level: 'aal1',
  factors: [] as { id: string; factor_type: string; status: string }[],
  tables: {} as Record<string, unknown[]>,
  isAdmin: true,
  log: [] as string[],
  rpc: [] as [string, any][],
}));

vi.mock('../src/lib/supabase', () => {
  const ok = (data: unknown) => Promise.resolve({ data, error: null });
  const query = (table: string) => {
    let op = 'select';
    const q: any = {
      select: () => q,
      eq: () => q,
      order: () => q,
      delete: () => { op = 'delete'; return q; },
      update: () => { op = 'update'; return q; },
      then: (done: any, fail: any) => { fake.log.push(`${op} ${table}`); return ok(fake.tables[table] ?? []).then(done, fail); },
    };
    return q;
  };
  return {
    getSupabase: () => ({
      auth: {
        getSession: () => ok({ session: fake.user ? { user: fake.user } : null }),
        signOut: () => { fake.log.push('sair'); fake.user = null; return ok(null); },
        mfa: {
          getAuthenticatorAssuranceLevel: () => ok({ currentLevel: fake.level }),
          listFactors: () => ok({ all: fake.factors, totp: fake.factors.filter((f) => f.status === 'verified') }),
        },
      },
      from: query,
      rpc: (name: string, args: unknown) => { fake.rpc.push([name, args]); return ok(name === 'is_admin' ? fake.isAdmin : 'token'); },
      storage: {
        from: () => ({
          list: (folder: string) => ok([{ name: 'p1.webp' }, { name: 'p1_thumb.webp' }].map((f) => ({ ...f, folder }))),
          remove: (paths: string[]) => { fake.log.push(`apaga ${paths.join(',')}`); return ok([]); },
        }),
      },
    }),
  };
});

beforeEach(() => Object.assign(fake, { user: { id: 'u' }, level: 'aal2', factors: [], tables: { admins: [{ auth_uid: 'u' }] }, isAdmin: true, log: [], rpc: [] }));

describe('situação do acesso', () => {
  test('sem sessão ou com sessão de convidado pede a senha', async () => {
    fake.user = null;
    expect(await admin.adminStatus()).toBe('login');
    fake.user = { id: 'u', is_anonymous: true };
    expect(await admin.adminStatus()).toBe('login');
  });

  test('só a senha não basta: pede o código ou o cadastro do autenticador', async () => {
    fake.level = 'aal1';
    expect(await admin.adminStatus()).toBe('enroll');
    fake.factors = [{ id: 'f', factor_type: 'totp', status: 'verified' }];
    expect(await admin.adminStatus()).toBe('code');
  });

  test('com o código, libera o painel', async () => {
    expect(await admin.adminStatus()).toBe('admin');
  });

  test('conta que não é a administradora é desconectada', async () => {
    fake.tables.admins = [];
    await expect(admin.adminStatus()).rejects.toThrow(/não é a administradora/);
    expect(fake.log).toContain('sair');
  });
});

describe('dados do painel', () => {
  test('junta e-mail e resposta, marca repetidos e deixa a aniversariante fora', async () => {
    fake.tables.guests = [
      { id: 'eu', name: 'Eu', avatar: 0, blocked: false },
      { id: 'a', name: 'Ana', avatar: 3, blocked: false },
      { id: 'b', name: 'Bia', avatar: 5, blocked: true },
    ];
    fake.tables.guest_private = [{ guest_id: 'a', email: 'Mesmo@exemplo.com' }, { guest_id: 'b', email: 'mesmo@exemplo.com' }];
    fake.tables.rsvps = [{ guest_id: 'a', choice: 'sim' }, { guest_id: 'eu', choice: 'sim' }];
    expect(await admin.listGuests()).toEqual([
      { id: 'a', name: 'Ana', avatar: 3, blocked: false, email: 'Mesmo@exemplo.com', choice: 'sim', duplicateEmail: true },
      { id: 'b', name: 'Bia', avatar: 5, blocked: true, email: 'mesmo@exemplo.com', choice: null, duplicateEmail: true },
    ]);
  });

  test('remover apaga os arquivos antes do cadastro', async () => {
    await admin.removeGuest('a');
    expect(fake.log).toEqual(['apaga a/p1.webp,a/p1_thumb.webp', 'delete guests']);
  });

  test('o novo link do convite leva uma chave longa e imprevisível', async () => {
    const first = await admin.newInviteLink();
    const second = await admin.newInviteLink();
    expect(first).not.toBe(second);
    const key = new URL(first).hash.slice(3);
    expect(key).toMatch(/^[0-9a-f]{48}$/);
    expect(fake.rpc[0]).toEqual(['admin_set_invite_key', { p_key: key }]);
  });

  test('link de volta novo usa o endereço do site', async () => {
    expect(await admin.newReturnLink('a')).toBe(`${location.origin}/voltar#t=token`);
  });
});
