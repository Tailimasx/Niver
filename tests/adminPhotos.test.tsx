// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as admin from '../src/lib/adminApi';
import * as api from '../src/lib/api';

vi.mock('../src/lib/adminApi', () => ({
  adminStatus: vi.fn(), signOut: vi.fn(), listGuests: vi.fn(), updatePhoto: vi.fn(),
  adminDeletePhoto: vi.fn(), getStats: vi.fn(), downloadZip: vi.fn(),
}));
vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  listPhotos: vi.fn(),
}));

const photo: api.Photo = {
  id: 'p1', url: 'u', thumbUrl: 't', caption: 'legenda velha', category: 'antes',
  author: { id: 'a', name: 'Ana', avatar: 3 }, counts: { '🔥': 2, '😂': 1 }, mine: [], comments: 0,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(admin.adminStatus).mockResolvedValue('admin');
  vi.mocked(admin.listGuests).mockResolvedValue([]);
  vi.mocked(admin.getStats).mockResolvedValue({ photos: 12, reactions: 40, bytes: 5 * 1024 * 1024 });
  vi.mocked(api.listPhotos).mockResolvedValue([photo]);
});
afterEach(cleanup);

async function open() {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/admin']}><App /></MemoryRouter>);
  await user.click(await screen.findByRole('tab', { name: 'Fotos' }));
  const card = within((await screen.findByRole('heading', { name: 'Ana' })).closest('li')!);
  return { user, card };
}

describe('painel de fotos', () => {
  test('mostra totais, espaço usado, autoria e reações', async () => {
    const { card } = await open();
    expect((await screen.findByRole('list', { name: 'Totais das fotos' })).textContent).toBe('12fotos40reações5,0 MBde 1 GB usados');
    expect(card.getByText('3 reações')).toBeTruthy();
    expect(api.listPhotos).toHaveBeenCalledWith('todas');
  });

  test('edita legenda e categoria', async () => {
    const { user, card } = await open();
    await user.clear(card.getByLabelText('Legenda'));
    await user.type(card.getByLabelText('Legenda'), 'nova');
    await user.selectOptions(card.getByLabelText('Categoria'), 'evento');
    await user.click(card.getByRole('button', { name: 'Salvar' }));
    expect(admin.updatePhoto).toHaveBeenCalledWith('p1', { caption: 'nova', category: 'evento' });
    expect(await card.findByText('Salvo ✓')).toBeTruthy();
  });

  test('excluir pede confirmação e tira da lista', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, card } = await open();
    await user.click(card.getByRole('button', { name: 'Excluir' }));
    expect(admin.adminDeletePhoto).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    vi.mocked(api.listPhotos).mockResolvedValue([]);
    await user.click(card.getByRole('button', { name: 'Excluir' }));
    expect(admin.adminDeletePhoto).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('Nenhuma foto ainda.')).toBeTruthy();
  });

  test('baixa o ZIP mostrando o andamento', async () => {
    let finish!: (blob: Blob) => void;
    vi.mocked(admin.downloadZip).mockImplementation((progress) => {
      progress(1, 3);
      return new Promise((ok) => { finish = ok; });
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = () => 'blob:zip';
    URL.revokeObjectURL = () => {};
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Baixar fotos (ZIP)' }));
    expect(screen.getByRole('button', { name: 'Baixando 1 de 3...' })).toBeTruthy();
    finish(new Blob(['z']));
    expect(await screen.findByRole('button', { name: 'Baixar fotos (ZIP)' })).toBeTruthy();
    expect(click).toHaveBeenCalled();
  });
});
