// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';
import * as image from '../src/lib/image';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  uploadPhoto: vi.fn(),
}));
vi.mock('../src/lib/image', async (original) => ({
  ...(await original<typeof import('../src/lib/image')>()),
  prepareImage: vi.fn(),
}));

const PREPARED = { full: new Blob(['f']), thumb: new Blob(['t']), width: 800, height: 600, ext: 'webp' as const };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00-03:00'));
  window.scrollTo = () => {};
  URL.createObjectURL = () => 'blob:previa';
  URL.revokeObjectURL = () => {};
  vi.mocked(api.getMe).mockResolvedValue({ id: '1', name: 'Bia', avatar: 5, isAdmin: false });
  vi.mocked(api.uploadPhoto).mockResolvedValue();
  vi.mocked(image.prepareImage).mockResolvedValue(PREPARED);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const photo = (name = 'a.jpg', type = 'image/jpeg') => new File(['x'], name, { type });

async function open() {
  const user = userEvent.setup({ applyAccept: false });
  render(<MemoryRouter initialEntries={['/enviar']}><App /></MemoryRouter>);
  const input = (await screen.findByLabelText(/Escolher uma foto/)) as HTMLInputElement;
  return { user, input };
}
async function choose(caption = '') {
  const { user, input } = await open();
  await user.upload(input, photo());
  await screen.findByRole('img', { name: 'Pré-visualização' });
  if (caption) await user.type(screen.getByLabelText(/Legenda/), caption);
  return user;
}
const review = () => screen.getByRole('button', { name: 'Revisar e publicar' });
const publish = () => screen.getByRole('button', { name: /^Publicar$|Enviando/ }) as HTMLButtonElement;

describe('envio de foto', () => {
  test('arquivo recusado explica o motivo e nem é processado', async () => {
    const { user, input } = await open();
    await user.upload(input, photo('IMG.HEIC', 'image/heic'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/JPG/);
    expect(image.prepareImage).not.toHaveBeenCalled();
  });

  test('nada é enviado antes da confirmação', async () => {
    const user = await choose('Eu no rolê');
    await user.click(review());
    expect(screen.getByRole('heading', { name: 'Publicar essa foto?' })).toBeTruthy();
    expect(api.uploadPhoto).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(api.uploadPhoto).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/Legenda/) as HTMLTextAreaElement).value).toBe('Eu no rolê');
  });

  test('confirmar publica com a legenda e oferece ver a galeria', async () => {
    const user = await choose('Eu no rolê');
    await user.click(review());
    await user.click(publish());
    expect(api.uploadPhoto).toHaveBeenCalledWith({ ...PREPARED, caption: 'Eu no rolê', category: 'antes' });
    expect(await screen.findByRole('link', { name: 'Ver as fotos' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Enviar outra' }));
    expect(screen.getByLabelText(/Escolher uma foto/)).toBeTruthy();
  });

  test('toque duplo envia uma vez', async () => {
    vi.mocked(api.uploadPhoto).mockReturnValue(new Promise(() => {}));
    const user = await choose();
    await user.click(review());
    const button = publish();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.uploadPhoto).toHaveBeenCalledTimes(1);
    expect(publish().disabled).toBe(true);
  });

  test('falha mantém a foto e a legenda', async () => {
    vi.mocked(api.uploadPhoto).mockRejectedValue(new api.ApiError('Não consegui enviar a foto.'));
    const user = await choose('Eu no rolê');
    await user.click(review());
    await user.click(publish());
    expect((await screen.findByRole('alert')).textContent).toBe('Não consegui enviar a foto.');
    expect(screen.getByRole('img', { name: 'Pré-visualização' })).toBeTruthy();
    expect((screen.getByLabelText(/Legenda/) as HTMLTextAreaElement).value).toBe('Eu no rolê');
  });

  test('a legenda para em 250 caracteres', async () => {
    await choose();
    expect((screen.getByLabelText(/Legenda/) as HTMLTextAreaElement).maxLength).toBe(250);
  });

  test('antes de 12/12 não pergunta a categoria', async () => {
    await choose();
    expect(screen.queryByText('É do rolê ou lembrança antiga?')).toBeNull();
  });

  test.each([
    ['Do rolê', 'evento'],
    ['Lembrança antiga', 'antes'],
  ])('de 12/12 em diante pergunta a categoria: %s', async (label, category) => {
    vi.setSystemTime(new Date('2026-12-12T22:00:00-03:00'));
    const user = await choose();
    expect(screen.getByText('É do rolê ou lembrança antiga?')).toBeTruthy();
    expect((screen.getByRole('radio', { name: 'Do rolê' }) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole('radio', { name: label }));
    await user.click(review());
    await user.click(publish());
    expect(vi.mocked(api.uploadPhoto).mock.calls[0][0].category).toBe(category);
  });
});
