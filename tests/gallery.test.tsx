// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  listPhotos: vi.fn(),
  setReaction: vi.fn(),
  deletePhoto: vi.fn(),
}));

// o Embla mede a tela, o que o jsdom não faz: trocamos por um carrossel que só guarda a posição
vi.mock('embla-carousel-react', () => ({
  default: () => {
    const embla = useMemo(() => {
      let index = 0;
      const listeners = new Set<() => void>();
      const slides = () => document.querySelectorAll('[data-slide]').length;
      const go = (n: number) => { index = (n + slides()) % slides(); listeners.forEach((f) => f()); };
      const api: any = {
        selectedScrollSnap: () => index,
        scrollNext: () => go(index + 1),
        scrollPrev: () => go(index - 1),
        on: (event: string, f: () => void) => { if (event === 'select') listeners.add(f); return api; },
        off: (_: string, f: () => void) => { listeners.delete(f); return api; },
      };
      return api;
    }, []);
    return [() => {}, embla];
  },
}));

const ME = { id: 'eu', name: 'Bia', avatar: 5, isAdmin: false };
const photo = (id: string, over: Partial<api.Photo> = {}): api.Photo => ({
  id, url: `https://f/${id}.webp`, thumbUrl: `https://f/${id}_t.webp`, caption: `legenda ${id}`, category: 'antes',
  author: { id: 'outro', name: 'Rafa', avatar: 3 }, counts: {}, mine: [], ...over,
});
const THREE = [photo('1', { counts: { '❤️': 2 } }), photo('2', { author: { id: 'eu', name: 'Bia', avatar: 5 }, caption: '' }), photo('3')];

let reduced = false;
beforeEach(() => {
  vi.resetAllMocks();
  reduced = false;
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as any;
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00-03:00'));
  vi.mocked(api.getMe).mockResolvedValue(ME);
  vi.mocked(api.listPhotos).mockResolvedValue(THREE);
  vi.mocked(api.setReaction).mockResolvedValue();
  vi.mocked(api.deletePhoto).mockResolvedValue();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function open(path = '/fotos') {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  await screen.findByRole('tablist');
  return user;
}
const position = () => screen.getByTestId('posicao').textContent;
const tick = (ms = 5000) => act(() => { vi.advanceTimersByTime(ms); });
const heart = () => screen.getByRole('button', { name: /^❤️/ });

describe('galeria', () => {
  test('avatar e nome de quem enviou aparecem com e sem legenda', async () => {
    const user = await open();
    await screen.findByTestId('autoria');
    const author = () => screen.getByTestId('autoria');
    expect(author().textContent).toBe('Rafalegenda 1');
    expect(author().querySelector('img')!.getAttribute('src')).toBe('/img/avatar-3.webp');
    await user.click(screen.getByRole('button', { name: 'Próxima foto' }));
    expect(author().textContent).toBe('Bia');
  });

  test('abas não misturam categorias', async () => {
    vi.setSystemTime(new Date('2026-12-13T09:00:00-03:00'));
    const user = await open();
    await user.click(screen.getByRole('tab', { name: 'Antes do evento' }));
    await screen.findByText('legenda 1');
    expect(api.listPhotos).toHaveBeenLastCalledWith('antes');
    vi.mocked(api.listPhotos).mockResolvedValue([photo('9', { category: 'evento', caption: 'no rolê' })]);
    await user.click(screen.getByRole('tab', { name: 'Dia do evento' }));
    expect(await screen.findByText('no rolê')).toBeTruthy();
    expect(api.listPhotos).toHaveBeenLastCalledWith('evento');
    expect(screen.queryByText('legenda 1')).toBeNull();
  });

  test('antes de 12/12 o dia do evento fica em breve, sem envio', async () => {
    const user = await open();
    await screen.findByTestId('autoria');
    await user.click(screen.getByRole('tab', { name: 'Dia do evento' }));
    expect(screen.getByRole('heading', { name: 'Disponível em breve' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Enviar uma foto' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Enviar foto' })).toBeNull();
    expect(api.listPhotos).not.toHaveBeenCalledWith('evento');
  });

  test('em 12/12 o envio no dia do evento é liberado', async () => {
    vi.setSystemTime(new Date('2026-12-12T00:00:00-03:00'));
    vi.mocked(api.listPhotos).mockResolvedValue([]);
    await open('/fotos?ver=evento');
    expect(await screen.findByRole('link', { name: 'Enviar uma foto' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Enviar foto' })).toBeTruthy();
    expect(screen.queryByText('Disponível em breve')).toBeNull();
  });

  test('durante a festa abre no dia do evento', async () => {
    vi.setSystemTime(new Date('2026-12-12T22:00:00-03:00'));
    await open();
    expect(api.listPhotos).toHaveBeenLastCalledWith('evento');
  });

  test('zero fotos mostra o convite para enviar', async () => {
    vi.mocked(api.listPhotos).mockResolvedValue([]);
    await open();
    expect(await screen.findByText('Ainda não tem foto aqui')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Enviar uma foto' }).getAttribute('href')).toBe('/enviar');
  });

  test('uma foto não tem ciclo nem controles', async () => {
    vi.mocked(api.listPhotos).mockResolvedValue([THREE[0]]);
    await open();
    await screen.findByTestId('autoria');
    expect(screen.queryByRole('button', { name: /Próxima|Pausar|Retomar/ })).toBeNull();
  });

  test('só a foto atual e as vizinhas são carregadas', async () => {
    vi.mocked(api.listPhotos).mockResolvedValue(['1', '2', '3', '4', '5', '6'].map((id) => photo(id)));
    await open();
    await screen.findByTestId('autoria');
    const loaded = [...document.querySelectorAll('[data-slide] img')].map((i) => i.getAttribute('src'));
    expect(loaded).toEqual(['https://f/1.webp', 'https://f/2.webp', 'https://f/6.webp']);
  });
});

describe('troca automática', () => {
  test('passa a cada 5 s e volta ao começo', async () => {
    await open();
    await screen.findByTestId('autoria');
    expect(position()).toBe('1 de 3');
    await tick(4999);
    expect(position()).toBe('1 de 3');
    await tick(1);
    expect(position()).toBe('2 de 3');
    await tick();
    await tick();
    expect(position()).toBe('1 de 3');
  });

  test('para no botão de pausa e volta ao retomar', async () => {
    const user = await open();
    await user.click(await screen.findByRole('button', { name: 'Pausar' }));
    await tick(15000);
    expect(position()).toBe('1 de 3');
    await user.click(screen.getByRole('button', { name: 'Retomar' }));
    await tick();
    expect(position()).toBe('2 de 3');
  });

  test('para ao tocar na foto', async () => {
    await open();
    await screen.findByTestId('autoria');
    fireEvent.pointerDown(screen.getByTestId('carrossel'));
    await tick(15000);
    expect(position()).toBe('1 de 3');
  });

  test('para ao reagir', async () => {
    const user = await open();
    await screen.findByTestId('autoria');
    await user.click(heart());
    await tick(15000);
    expect(position()).toBe('1 de 3');
  });

  test('fica desligada para quem pede menos movimento', async () => {
    reduced = true;
    await open();
    await screen.findByTestId('autoria');
    await tick(15000);
    expect(position()).toBe('1 de 3');
    expect(screen.getByRole('button', { name: 'Retomar' })).toBeTruthy();
  });
});

describe('reações', () => {
  test('os seis emojis usam os desenhos 3D com o emoji como texto', async () => {
    await open();
    await screen.findByTestId('autoria');
    const images = screen.getByRole('group', { name: 'Reações' }).querySelectorAll('img');
    expect([...images].map((i) => i.alt)).toEqual(['😂', '❤️', '🔥', '🥰', '😢', '🤣']);
    expect(images[1].getAttribute('src')).toBe('/emoji/heart.png');
  });

  test('a contagem muda na hora', async () => {
    vi.mocked(api.setReaction).mockReturnValue(new Promise(() => {}));
    const user = await open();
    await screen.findByTestId('autoria');
    expect(heart().textContent).toBe('2');
    await user.click(heart());
    expect(heart().textContent).toBe('3');
    expect(heart().getAttribute('aria-pressed')).toBe('true');
    expect(api.setReaction).toHaveBeenCalledWith('1', '❤️', true);
  });

  test('toque repetido enquanto grava não duplica', async () => {
    vi.mocked(api.setReaction).mockReturnValue(new Promise(() => {}));
    const user = await open();
    await screen.findByTestId('autoria');
    await user.click(heart());
    await user.click(heart());
    expect(api.setReaction).toHaveBeenCalledTimes(1);
    expect(heart().textContent).toBe('3');
  });

  test('tocar de novo remove', async () => {
    const user = await open();
    await screen.findByTestId('autoria');
    await user.click(heart());
    await user.click(heart());
    expect(api.setReaction).toHaveBeenLastCalledWith('1', '❤️', false);
    expect(heart().textContent).toBe('2');
  });

  test('desfaz e avisa se falhar', async () => {
    vi.mocked(api.setReaction).mockRejectedValue(new api.ApiError('Sem conexão.'));
    const user = await open();
    await screen.findByTestId('autoria');
    await user.click(heart());
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão.');
    expect(heart().textContent).toBe('2');
    expect(heart().getAttribute('aria-pressed')).toBe('false');
  });
});

describe('excluir', () => {
  test('só aparece nas próprias e pede confirmação', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = await open();
    await screen.findByTestId('autoria');
    expect(screen.queryByRole('button', { name: 'Excluir minha foto' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Próxima foto' }));
    await user.click(screen.getByRole('button', { name: 'Excluir minha foto' }));
    expect(api.deletePhoto).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Excluir minha foto' }));
    expect(api.deletePhoto).toHaveBeenCalledWith('2');
    expect(await screen.findByText('1 de 2')).toBeTruthy();
  });
});
