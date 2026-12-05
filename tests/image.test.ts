import { readFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright-core';
import sharp from 'sharp';
import { transformWithOxc } from 'vite';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { validateFile } from '../src/lib/image';

const fileOf = (size: number, type: string, name: string) => ({ size, type, name }) as File;

describe('validação do arquivo', () => {
  test('10 MB passa e um byte a mais não', () => {
    expect(validateFile(fileOf(10_485_760, 'image/jpeg', 'a.jpg'))).toBeNull();
    expect(validateFile(fileOf(10_485_761, 'image/jpeg', 'a.jpg'))).toMatch(/10 MB/);
  });

  test.each(['image/jpeg', 'image/png', 'image/webp'])('aceita %s', (type) => {
    expect(validateFile(fileOf(1000, type, 'a'))).toBeNull();
  });

  test.each([['image/heic', 'IMG_1.HEIC'], ['', 'IMG_2.heif']])('HEIC (%s %s) recebe a orientação de enviar em JPG', (type, name) => {
    expect(validateFile(fileOf(1000, type, name))).toMatch(/HEIC.*JPG/s);
  });

  test.each([['video/mp4', 'a.mp4'], ['image/gif', 'a.gif'], ['application/pdf', 'a.pdf']])('recusa %s', (type, name) => {
    expect(validateFile(fileOf(1000, type, name))).toMatch(/JPG, PNG ou WebP/);
  });
});

// o preparo usa canvas: roda no navegador de verdade (Edge, ou BROWSER=chrome)
describe('preparo no navegador', () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    browser = await chromium.launch({ channel: process.env.BROWSER ?? 'msedge' });
    page = await browser.newPage();
    const { code } = await transformWithOxc(readFileSync('src/lib/image.ts', 'utf8'), 'image.ts');
    await page.addScriptTag({ type: 'module', content: `${code}\nwindow.prepareImage = prepareImage;` });
    await page.waitForFunction('window.prepareImage');
  });
  afterAll(() => browser?.close());

  /** Roda o preparo na página; `source` é um trecho que devolve o File de entrada. */
  async function prepare(source: string) {
    const out = (await page.evaluate(`(async () => {
      const file = await (async () => { ${source} })();
      const r = await window.prepareImage(file);
      const b64 = async (blob) => { const bytes = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
      return { width: r.width, height: r.height, ext: r.ext, full: await b64(r.full), thumb: await b64(r.thumb), type: r.full.type };
    })()`)) as { width: number; height: number; ext: string; type: string; full: string; thumb: string };
    return { ...out, full: Buffer.from(out.full, 'base64'), thumb: Buffer.from(out.thumb, 'base64') };
  }

  test('foto girada sai em pé e sem localização', async () => {
    const input = readFileSync('tests/fixtures/rotated-gps.jpg');
    const before = await sharp(input).metadata();
    expect([before.orientation, before.exif !== undefined]).toEqual([6, true]);

    const out = await prepare(`const bytes = Uint8Array.from(atob('${input.toString('base64')}'), (c) => c.charCodeAt(0));
      return new File([bytes], 'a.jpg', { type: 'image/jpeg' });`);

    expect([out.width, out.height]).toEqual([400, 600]);
    for (const blob of [out.full, out.thumb]) {
      const meta = await sharp(blob).metadata();
      expect([meta.exif, meta.orientation ?? 1]).toEqual([undefined, 1]);
    }
    // o lado vermelho (esquerda no arquivo) tem que ir para cima
    const { data, info } = await sharp(out.full).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (y: number) => [...data.subarray((y * info.width + 200) * 3, (y * info.width + 200) * 3 + 3)];
    expect(pixel(50)[0]).toBeGreaterThan(200);
    expect(pixel(550)[2]).toBeGreaterThan(200);
  });

  test('foto enorme e cheia de detalhe sai com no máximo 2048 px e 2 MB', async () => {
    const out = await prepare(`const c = document.createElement('canvas'); c.width = 4000; c.height = 3000;
      const g = c.getContext('2d'); const img = g.createImageData(4000, 3000);
      for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
      g.putImageData(img, 0, 0);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
      return new File([blob], 'ruido.jpg', { type: 'image/jpeg' });`);
    expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(2048);
    expect(out.full.length).toBeLessThanOrEqual(2_097_152);
    const full = await sharp(out.full).metadata();
    expect([full.width, full.height]).toEqual([out.width, out.height]);
    const thumb = await sharp(out.thumb).metadata();
    expect(Math.max(thumb.width!, thumb.height!)).toBe(400);
    expect(out.type).toBe(out.ext === 'webp' ? 'image/webp' : 'image/jpeg');
  });

  test('foto pequena não é ampliada', async () => {
    const out = await prepare(`const c = document.createElement('canvas'); c.width = 120; c.height = 80;
      c.getContext('2d').fillRect(0, 0, 60, 80);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      return new File([blob], 'p.png', { type: 'image/png' });`);
    expect([out.width, out.height, out.ext]).toEqual([120, 80, 'webp']);
  });

  test('arquivo que não é imagem de verdade gera aviso em português', async () => {
    await expect(prepare(`return new File(['oi'], 'x.jpg', { type: 'image/jpeg' });`)).rejects.toThrow(/Não consegui abrir essa imagem/);
  });
});
