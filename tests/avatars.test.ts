import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { ADMIN_AVATAR, AVATAR_ORDER, avatarUrl } from '../src/lib/avatars';

describe('avatares', () => {
  test('a grade tem os 12 avatares na ordem escolhida, sem o da aniversariante', () => {
    expect(AVATAR_ORDER).toEqual([3, 9, 6, 10, 5, 1, 11, 12, 7, 4, 8, 2]);
    expect(AVATAR_ORDER).not.toContain(ADMIN_AVATAR);
  });

  test.each([...AVATAR_ORDER, ADMIN_AVATAR])('o avatar %i é um quadrado de 384 px', async (id) => {
    const file = `public${avatarUrl(id)}`;
    expect(existsSync(file)).toBe(true);
    const { width, height } = await sharp(file).metadata();
    expect([width, height]).toEqual([384, 384]);
  });

  test.each(['fundo-principal', 'imagem-convite'])('%s tem versão otimizada', (name) => {
    expect(existsSync(`public/img/${name}.webp`)).toBe(true);
  });
});
