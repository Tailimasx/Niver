// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError, checkKey, claimReturn, getMe, register } from '../src/lib/api';

// troca só a fronteira com a rede: o cliente do Supabase
const fake = vi.hoisted(() => ({
  session: null as object | null,
  signIns: 0,
  rpc: vi.fn(),
}));

vi.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: fake.session }, error: null }),
      signInAnonymously: async () => {
        fake.signIns++;
        fake.session = {};
        return { data: {}, error: null };
      },
    },
    rpc: fake.rpc,
  }),
}));

beforeEach(() => {
  fake.session = null;
  fake.signIns = 0;
  fake.rpc.mockReset();
});

describe('api', () => {
  test('quem nunca entrou não cria sessão só por visitar', async () => {
    expect(await getMe()).toBeNull();
    fake.rpc.mockResolvedValue({ data: true, error: null });
    expect(await checkKey('certa')).toBe(true);
    expect(fake.signIns).toBe(0);
  });

  test('o cadastro cria a sessão e devolve o link de volta', async () => {
    fake.rpc.mockResolvedValue({ data: 'abc123', error: null });
    const { returnLink } = await register('certa', 'Bia', 'bia@exemplo.com', 5);
    expect(returnLink).toBe(`${location.origin}/voltar#t=abc123`);
    expect(fake.rpc).toHaveBeenCalledWith('register_guest', { p_key: 'certa', p_name: 'Bia', p_email: 'bia@exemplo.com', p_avatar: 5 });
    expect(fake.signIns).toBe(1);
  });

  test('duas chamadas ao mesmo tempo criam uma sessão só', async () => {
    fake.rpc.mockResolvedValue({ data: 'id', error: null });
    await Promise.all([claimReturn('t'), claimReturn('t')]);
    expect(fake.signIns).toBe(1);
  });

  test('mensagem do banco chega inteira', async () => {
    fake.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'Link de volta inválido.' } });
    await expect(claimReturn('velho')).rejects.toThrow('Link de volta inválido.');
  });

  test('falha de rede ou projeto pausado vira aviso em português', async () => {
    fake.rpc.mockResolvedValue({ data: null, error: { code: '', message: 'TypeError: Failed to fetch' } });
    const failure = checkKey('certa');
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toThrow(/Não consegui falar com a festa/);
  });
});
