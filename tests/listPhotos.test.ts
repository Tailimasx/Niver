// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { listPhotos } from '../src/lib/api';

const fake = vi.hoisted(() => ({ filters: [] as unknown[][], signed: [] as string[], rows: [] as unknown[] }));

vi.mock('../src/lib/supabase', () => ({
  getSupabase: () => ({
    rpc: () => Promise.resolve({ data: 'eu', error: null }),
    from: () => {
      const q: any = {
        select: () => q, order: () => q,
        eq: (...a: unknown[]) => { fake.filters.push(a); return q; },
        then: (done: any, no: any) => Promise.resolve({ data: fake.rows, error: null }).then(done, no),
      };
      return q;
    },
    storage: {
      from: () => ({
        createSignedUrls: (paths: string[]) => {
          fake.signed = paths;
          return Promise.resolve({ data: paths.map((path) => ({ path, signedUrl: `https://s/${path}?t=1` })), error: null });
        },
      }),
    },
  }),
}));

beforeEach(() => {
  fake.filters = [];
  fake.signed = [];
  fake.rows = [{
    id: 'p', caption: null, category: 'evento', path: 'g/p.webp', thumb_path: 'g/p_thumb.webp',
    author: { id: 'g', name: 'Rafa', avatar: 3 },
    reactions: [{ guest_id: 'eu', emoji: '🔥' }, { guest_id: 'x', emoji: '🔥' }, { guest_id: 'x', emoji: '😂' }],
    comments: [{ count: 2 }],
  }];
});

describe('lista de fotos', () => {
  test('conta reações, marca as minhas e usa endereços temporários', async () => {
    expect(await listPhotos('evento')).toEqual([{
      id: 'p', caption: '', category: 'evento', url: 'https://s/g/p.webp?t=1', thumbUrl: 'https://s/g/p_thumb.webp?t=1',
      author: { id: 'g', name: 'Rafa', avatar: 3 }, counts: { '🔥': 2, '😂': 1 }, mine: ['🔥'], comments: 2,
    }]);
    expect(fake.filters).toEqual([['category', 'evento']]);
  });

  test('"todas" não filtra e galeria vazia não pede endereços', async () => {
    fake.rows = [];
    expect(await listPhotos('todas')).toEqual([]);
    expect(fake.filters).toEqual([]);
    expect(fake.signed).toEqual([]);
  });
});
