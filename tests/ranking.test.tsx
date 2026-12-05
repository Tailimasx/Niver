// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';
import { topPhotos } from '../src/lib/ranking';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  listPhotos: vi.fn(),
}));

const photo = (id: string, counts: Record<string, number> = {}): api.Photo => ({
  id, url: `https://f/${id}.webp`, thumbUrl: `https://f/${id}_t.webp`, caption: `legenda ${id}`, category: 'antes',
  author: { id: `g${id}`, name: `Pessoa ${id}`, avatar: 3 }, counts, mine: [], comments: 0,
});
const CALL = 'Envie uma foto, ganhe reações e entre no ranking!';

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getMe).mockResolvedValue({ id: 'eu', name: 'Bia', avatar: 5, isAdmin: false });
  vi.mocked(api.listPhotos).mockResolvedValue([]);
});
afterEach(cleanup);

const open = async () => {
  render(<MemoryRouter initialEntries={['/ranking']}><App /></MemoryRouter>);
  return within(await screen.findByRole('list', { name: 'Ranking' })).getAllByRole('listitem');
};

describe('quem entra no ranking', () => {
  test('soma todos os emojis, ordena e corta em cinco', () => {
    const list = [photo('a', { '🔥': 1 }), photo('b', { '🔥': 2, '😂': 3 }), photo('c', { '❤️': 4 }),
      photo('d', { '❤️': 2 }), photo('e', { '❤️': 3 }), photo('f', { '❤️': 6 })];
    expect(topPhotos(list).map((p) => [p.photo.id, p.total])).toEqual([['f', 6], ['b', 5], ['c', 4], ['e', 3], ['d', 2]]);
  });

  test('foto sem reação fica de fora', () => {
    expect(topPhotos([photo('a'), photo('b', { '🔥': 0 })])).toEqual([]);
  });

  test('no empate, a foto enviada primeiro fica na frente', () => {
    // a lista chega da mais nova para a mais antiga
    expect(topPhotos([photo('nova', { '🔥': 2 }), photo('antiga', { '😂': 2 })]).map((p) => p.photo.id)).toEqual(['antiga', 'nova']);
  });
});

describe('tela do ranking', () => {
  test('ouro, prata e bronze nos três primeiros, número nos demais', async () => {
    vi.mocked(api.listPhotos).mockResolvedValue([5, 4, 3, 2, 1].map((n) => photo(String(n), { '🔥': n })));
    const rows = await open();
    expect(api.listPhotos).toHaveBeenCalledWith('todas');
    expect(rows).toHaveLength(5);
    expect(rows.slice(0, 3).map((r) => within(r).getByRole('img', { name: /Troféu/ }).getAttribute('aria-label')))
      .toEqual(['Troféu de ouro, 1º lugar', 'Troféu de prata, 2º lugar', 'Troféu de bronze, 3º lugar']);
    expect(within(rows[3]).queryByRole('img', { name: /Troféu/ })).toBeNull();
    expect(within(rows[3]).getByText('4º')).toBeTruthy();
    expect(rows[0].textContent).toContain('Pessoa 5');
    expect(rows[0].textContent).toContain('5 reações');
    expect(rows[4].textContent).toContain('1 reação');
    expect(screen.queryByText(CALL)).toBeNull();
  });

  test('sem fotos suficientes mostra as vagas e o convite para enviar', async () => {
    vi.mocked(api.listPhotos).mockResolvedValue([photo('a', { '🔥': 1 })]);
    const rows = await open();
    expect(rows).toHaveLength(5);
    expect(rows.filter((r) => r.textContent!.includes('Vaga aberta'))).toHaveLength(4);
    expect(screen.getByText(CALL)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Enviar uma foto' }).getAttribute('href')).toBe('/enviar');
  });

  test('falha ao carregar permite tentar de novo', async () => {
    vi.mocked(api.listPhotos).mockRejectedValueOnce(new api.ApiError('Não consegui falar com a festa agora.'));
    const user = userEvent.setup();
    render(<MemoryRouter initialEntries={['/ranking']}><App /></MemoryRouter>);
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('list', { name: 'Ranking' })).toBeTruthy();
  });

  test('o menu leva ao ranking', async () => {
    await open();
    expect(screen.getByRole('link', { name: 'Ranking' }).getAttribute('aria-current')).toBe('page');
  });
});
