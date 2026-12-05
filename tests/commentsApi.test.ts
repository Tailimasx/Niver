// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { addComment, deleteComment, listComments } from '../src/lib/api';

const fake = vi.hoisted(() => ({ calls: [] as unknown[][], result: null as unknown }));

vi.mock('../src/lib/supabase', () => ({
  getSupabase: () => {
    const query = (name: string): any => {
      const q: any = new Proxy({}, {
        get: (_, prop: string) => prop === 'then'
          ? (done: any, no: any) => Promise.resolve({ data: fake.result, error: null }).then(done, no)
          : (...args: unknown[]) => { fake.calls.push([name, prop, ...args]); return q; },
      });
      return q;
    };
    return { from: (table: string) => query(table), rpc: (fn: string, args: unknown) => { fake.calls.push(['rpc', fn, args]); return query(fn); } };
  },
}));

beforeEach(() => { fake.calls = []; fake.result = null; });

const ME = { id: 'eu', name: 'Bia', avatar: 5 };

describe('comentários na API', () => {
  test('lista da foto, do mais antigo ao mais novo, com o autor', async () => {
    fake.result = [];
    await listComments('p');
    expect(fake.calls).toContainEqual(['comments', 'eq', 'photo_id', 'p']);
    expect(fake.calls).toContainEqual(['comments', 'order', 'created_at']);
    expect(String(fake.calls.find((c) => c[1] === 'select')?.[2])).toContain('author:guests!comments_guest_id_fkey');
  });

  test('enviar usa uma requisição só e devolve o comentário com o autor', async () => {
    fake.result = { id: 'c1', body: 'oi', photo_id: 'p', guest_id: 'eu' };
    expect(await addComment('p', 'oi', ME)).toEqual({ id: 'c1', body: 'oi', author: ME });
    expect(fake.calls.filter((c) => c[0] === 'rpc')).toEqual([['rpc', 'add_comment', { p_photo: 'p', p_body: 'oi' }]]);
    expect(fake.calls.some((c) => c[0] === 'comments')).toBe(false);
  });

  test('excluir sem apagar nada avisa', async () => {
    fake.result = [];
    await expect(deleteComment('c1')).rejects.toThrow('Não deu para excluir esse comentário.');
    fake.result = [{ id: 'c1' }];
    await expect(deleteComment('c1')).resolves.toBeUndefined();
  });
});
