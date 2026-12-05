import JSZip from 'jszip';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { downloadZip, getStats, updatePhoto } from '../src/lib/adminApi';

const fake = vi.hoisted(() => ({ rows: [] as any[], updates: [] as unknown[] }));

vi.mock('../src/lib/supabase', () => {
  const ok = (data: unknown, extra = {}) => Promise.resolve({ data, error: null, ...extra });
  return {
    getSupabase: () => ({
      rpc: () => ok('eu'),
      from: (table: string) => {
        let counting = false;
        const q: any = {
          select: (_: string, o?: { head?: boolean }) => { counting = !!o?.head; return q; },
          order: () => q, eq: () => q,
          update: (v: unknown) => { fake.updates.push(v); return q; },
          then: (done: any, no: any) => ok(counting ? null : fake.rows, { count: table === 'photos' ? 2 : 7 }).then(done, no),
        };
        return q;
      },
      storage: {
        from: () => ({
          createSignedUrls: (paths: string[]) => ok(paths.map((path) => ({ path, signedUrl: `https://s/${path}` }))),
          list: (folder: string) => ok(folder === ''
            ? [{ name: 'g1', id: null }, { name: 'g2', id: null }]
            : [{ name: 'a', id: '1', metadata: { size: 1000 } }, { name: 'b', id: '2', metadata: { size: 500 } }]),
        }),
      },
    }),
  };
});

const row = (id: string, name: string, caption: string | null, category: string) => ({
  id, caption, category, path: `g/${id}.webp`, thumb_path: `g/${id}_thumb.webp`, author: { id: 'g', name, avatar: 3 }, reactions: [],
});

beforeEach(() => {
  fake.updates = [];
  // o banco devolve da mais nova para a mais antiga
  fake.rows = [row('nova', '=Zé/..', 'disse "oi"; tchau', 'evento'), row('velha', 'Ana', null, 'antes')];
  vi.stubGlobal('fetch', async (url: string) => new Response(`bytes de ${url}`));
});

describe('cópia das fotos', () => {
  test('o ZIP traz as fotos e a lista com autor, legenda e categoria', async () => {
    const progress: number[][] = [];
    const blob = await downloadZip((done, total) => progress.push([done, total]));
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual(['001-Ana.webp', '002-Ze.webp', 'lista.csv']);
    expect(await zip.file('001-Ana.webp')!.async('string')).toBe('bytes de https://s/g/velha.webp');
    expect(await zip.file('lista.csv')!.async('string')).toBe(
      '﻿arquivo;autor;legenda;categoria\r\n'
      + '"001-Ana.webp";"Ana";"";"Antes do evento"\r\n'
      // um nome começando com = não pode virar fórmula na planilha
      + '"002-Ze.webp";"\'=Zé/..";"disse ""oi""; tchau";"Dia do evento"\r\n');
    expect(progress.at(-1)).toEqual([2, 2]);
  });

  test('uma foto que não baixa interrompe com aviso', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 400 }));
    await expect(downloadZip(() => {})).rejects.toThrow(/baixar/i);
  });
});

describe('totais e edição', () => {
  test('soma fotos, reações e o espaço de todas as pastas', async () => {
    expect(await getStats()).toEqual({ photos: 2, reactions: 7, bytes: 3000 });
  });

  test('legenda vazia vira sem legenda', async () => {
    await updatePhoto('p', { caption: '   ', category: 'evento' });
    expect(fake.updates).toEqual([{ caption: null, category: 'evento' }]);
  });
});
