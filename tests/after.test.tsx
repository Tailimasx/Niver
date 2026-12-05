// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';
import { shuffleForVisit } from '../src/lib/shuffle';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  checkKey: vi.fn(),
  listPhotos: vi.fn(),
}));

const ALL = 'Tudo junto e misturado';
const HOLIDAY = 'Feriado nacional: aniversário do patrimônio público';

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  window.matchMedia = (() => ({ matches: true, addEventListener() {}, removeEventListener() {} })) as any;
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as any;
  window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} } as any;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T12:00:00-03:00'));
  vi.mocked(api.getMe).mockResolvedValue({ id: '1', name: 'Bia', avatar: 5, isAdmin: false });
  vi.mocked(api.checkKey).mockResolvedValue(true);
  vi.mocked(api.listPhotos).mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = (path = '/') => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return user;
};

describe('depois da festa', () => {
  test('a abertura mostra agradecimento e as duas opções', async () => {
    open();
    expect(await screen.findByRole('heading', { name: 'Obrigada por fazer parte!' })).toBeTruthy();
    expect(screen.getByRole('link', { name: new RegExp(ALL) })).toBeTruthy();
    expect(screen.getByRole('link', { name: new RegExp(HOLIDAY) })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Convite' })).toBeTruthy();
  });

  test('"Tudo junto e misturado" traz todas as fotos', async () => {
    const user = open();
    await user.click(await screen.findByRole('link', { name: new RegExp(ALL) }));
    expect(await screen.findByRole('tab', { name: 'Tudo', selected: true })).toBeTruthy();
    expect(api.listPhotos).toHaveBeenCalledWith('todas');
  });

  test('a segunda opção traz só o dia do evento', async () => {
    const user = open();
    await user.click(await screen.findByRole('link', { name: new RegExp(HOLIDAY) }));
    expect(await screen.findByRole('tab', { name: 'Dia do evento', selected: true })).toBeTruthy();
    expect(api.listPhotos).toHaveBeenCalledWith('evento');
    expect(api.listPhotos).not.toHaveBeenCalledWith('todas');
  });

  test('antes disso, quem tem sessão continua indo para o convite', async () => {
    vi.setSystemTime(new Date('2026-12-13T11:59:00-03:00'));
    open();
    await vi.waitFor(() => expect(api.getMe).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Obrigada por fazer parte!')).toBeNull();
  });

  test('quem não tem sessão nem link continua sem ver nada', async () => {
    vi.mocked(api.getMe).mockResolvedValue(null);
    open();
    expect(await screen.findByText(/Abra o link do convite/)).toBeTruthy();
  });
});

describe('ordem misturada', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ id: `f${i}` }));
  const ids = (list: { id: string }[]) => list.map((x) => x.id);

  test('mistura sem perder nem repetir foto', () => {
    const mixed = ids(shuffleForVisit(items));
    expect(mixed).not.toEqual(ids(items));
    expect([...mixed].sort()).toEqual(ids(items).sort());
  });

  test('fica igual durante a visita, mesmo com foto nova ou excluída', () => {
    const first = ids(shuffleForVisit(items));
    expect(ids(shuffleForVisit([...items].reverse()))).toEqual(first);
    expect(ids(shuffleForVisit(items.slice(1)))).toEqual(first.filter((id) => id !== 'f0'));
  });
});

describe('administradora no pós-festa', () => {
  test('o menu da abertura mostra o atalho para o painel', async () => {
    vi.mocked(api.getMe).mockResolvedValue({ id: '0', name: 'Aniversariante', avatar: 0, isAdmin: true });
    open();
    expect((await screen.findByRole('link', { name: 'Painel' })).getAttribute('href')).toBe('/admin');
  });
});
