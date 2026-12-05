// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { deletePhoto, uploadPhoto } from '../src/lib/api';

// troca só a fronteira com a rede: o cliente do Supabase
const fake = vi.hoisted(() => ({ log: [] as string[], fail: new Set<string>(), args: undefined as any }));

vi.mock('../src/lib/supabase', () => {
  const answer = (step: string, data: unknown = null) => {
    fake.log.push(step);
    return Promise.resolve(fake.fail.has(step) ? { data: null, error: { message: 'falhou' } } : { data, error: null });
  };
  return {
    getSupabase: () => ({
      rpc: (name: string, args: unknown) => {
        if (name === 'current_guest_id') return Promise.resolve({ data: 'g1', error: null });
        fake.args = args;
        return answer(name);
      },
      from: () => {
        let op = 'select';
        const q: any = {
          select: () => q, eq: () => q, single: () => q,
          delete: () => { op = 'delete'; return q; },
          then: (done: any, no: any) => answer(op, op === 'select' ? { path: 'g1/p.webp', thumb_path: 'g1/p_thumb.webp' } : null).then(done, no),
        };
        return q;
      },
      storage: {
        from: () => ({
          upload: (path: string) => answer(path.includes('_thumb') ? 'upload-thumb' : 'upload'),
          remove: (paths: string[]) => answer(`remove ${paths.length}`),
        }),
      },
    }),
  };
});

const input = { full: new Blob(['f']), thumb: new Blob(['t']), width: 800, height: 600, ext: 'webp' as const, caption: 'oi', category: 'antes' as const };

beforeEach(() => { fake.log = []; fake.fail.clear(); });

describe('arquivos das fotos', () => {
  test('envia a foto e a miniatura e só então registra', async () => {
    await uploadPhoto(input);
    expect(fake.log).toEqual(['upload', 'upload-thumb', 'create_photo']);
    expect(fake.args).toMatchObject({ p_ext: 'webp', p_caption: 'oi', p_category: 'antes', p_width: 800, p_height: 600 });
  });

  test('se o registro falhar, apaga o registro e os arquivos', async () => {
    fake.fail.add('create_photo');
    await expect(uploadPhoto(input)).rejects.toThrow();
    expect(fake.log).toEqual(['upload', 'upload-thumb', 'create_photo', 'delete', 'remove 2']);
  });

  test('sem confirmar que o registro não existe, os arquivos ficam (a foto pode ter sido criada)', async () => {
    fake.fail.add('create_photo').add('delete');
    await expect(uploadPhoto(input)).rejects.toThrow();
    expect(fake.log).not.toContain('remove 2');
  });

  test('excluir apaga o registro antes dos arquivos', async () => {
    await deletePhoto('p');
    expect(fake.log).toEqual(['select', 'delete', 'remove 2']);
  });
});
