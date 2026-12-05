// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  checkKey: vi.fn(),
  register: vi.fn(),
  claimReturn: vi.fn(),
  getEvent: vi.fn(),
  getMyRsvp: vi.fn(),
}));

const LINK = 'https://exemplo.test/voltar#t=segredo';
const BIA = { id: '1', name: 'Bia', avatar: 5, isAdmin: false };

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  vi.mocked(api.getMe).mockResolvedValue(null);
  vi.mocked(api.checkKey).mockResolvedValue(true);
  vi.mocked(api.register).mockResolvedValue({ returnLink: LINK });
  vi.mocked(api.getEvent).mockResolvedValue({ infoLines: [], allowed: [], forbidden: [] });
  vi.mocked(api.getMyRsvp).mockResolvedValue(null);
});
afterEach(cleanup);

const open = (path: string) => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return user;
};

async function fill(user: ReturnType<typeof userEvent.setup>, { avatar = true, name = 'Bia', email = 'bia@exemplo.com' } = {}) {
  await screen.findByLabelText('Seu nome');
  if (avatar) await user.click(screen.getByRole('radio', { name: 'Avatar 5' }));
  if (name) await user.type(screen.getByLabelText('Seu nome'), name);
  if (email) await user.type(screen.getByLabelText(/E-mail/), email);
}
const submit = () => screen.getByRole('button', { name: /Entrar na festa|Entrando/ }) as HTMLButtonElement;

describe('página inicial', () => {
  test('sem chave aparece o pedido do link do convite', async () => {
    open('/');
    expect(await screen.findByText(/Abra o link do convite/)).toBeTruthy();
    expect(screen.queryByText('Abrir meu convite')).toBeNull();
  });

  test('chave errada também pede o link', async () => {
    vi.mocked(api.checkKey).mockResolvedValue(false);
    open('/#k=errada');
    expect(await screen.findByText(/Abra o link do convite/)).toBeTruthy();
    expect(localStorage.getItem('convite-chave')).toBeNull();
  });

  test('chave certa abre o convite e fica guardada até o cadastro', async () => {
    const user = open('/#k=certa');
    await user.click(await screen.findByRole('link', { name: 'Abrir meu convite' }));
    expect(api.checkKey).toHaveBeenCalledWith('certa');
    expect(localStorage.getItem('convite-chave')).toBe('certa');
    expect(await screen.findByLabelText('Seu nome')).toBeTruthy();
  });

  test('a chave continua no endereço, para valer ao abrir em outro navegador', async () => {
    open('/#k=certa');
    const link = await screen.findByRole('link', { name: 'Abrir meu convite' });
    expect(link.getAttribute('href')).toBe('/entrar#k=certa');
  });

  test('o endereço do cadastro com a chave funciona em um navegador sem nada guardado', async () => {
    open('/entrar#k=certa');
    expect(await screen.findByLabelText('Seu nome')).toBeTruthy();
    expect(api.checkKey).toHaveBeenCalledWith('certa');
  });

  test('quem já abriu o link pode voltar pelo endereço sem a chave', async () => {
    open('/#k=certa');
    await screen.findByRole('link', { name: 'Abrir meu convite' });
    cleanup();
    sessionStorage.clear(); // aba fechada
    open('/');
    expect(await screen.findByRole('link', { name: 'Abrir meu convite' })).toBeTruthy();
  });

  test('quem já tem sessão vai direto para o convite', async () => {
    vi.mocked(api.getMe).mockResolvedValue(BIA);
    open('/');
    expect(await screen.findByTestId('pagina-convite')).toBeTruthy();
  });

  test('Supabase fora do ar mostra aviso amigável e permite tentar de novo', async () => {
    vi.mocked(api.checkKey).mockRejectedValueOnce(new api.ApiError('Não consegui falar com a festa agora.'));
    const user = open('/#k=certa');
    expect(await screen.findByText(/Não consegui falar com a festa/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('link', { name: 'Abrir meu convite' })).toBeTruthy();
  });
});

describe('identificação', () => {
  beforeEach(() => localStorage.setItem('convite-chave', 'certa'));

  test('mostra os 12 avatares na ordem combinada, sem o da aniversariante', async () => {
    open('/entrar');
    await screen.findByLabelText('Seu nome');
    const names = screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
    expect(names).toEqual([3, 9, 6, 10, 5, 1, 11, 12, 7, 4, 8, 2].map((n) => `Avatar ${n}`));
  });

  test.each([
    ['sem avatar', { avatar: false }, /avatar/i],
    ['sem nome', { name: '' }, /nome/i],
    ['com e-mail inválido', { email: 'bia@exemplo' }, /e-mail válido/i],
  ])('%s não chama o cadastro', async (_, data, message) => {
    const user = open('/entrar');
    await fill(user, data);
    await user.click(submit());
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(api.register).not.toHaveBeenCalled();
  });

  test('o botão fica desativado durante o envio', async () => {
    vi.mocked(api.register).mockReturnValue(new Promise(() => {}));
    const user = open('/entrar');
    await fill(user);
    await user.click(submit());
    expect(submit().disabled).toBe(true);
    await user.click(submit());
    expect(api.register).toHaveBeenCalledTimes(1);
  });

  test('falha de rede mantém os campos', async () => {
    vi.mocked(api.register).mockRejectedValue(new api.ApiError('Não consegui falar com a festa agora.'));
    const user = open('/entrar');
    await fill(user);
    await user.click(submit());
    expect((await screen.findByRole('alert')).textContent).toMatch(/Não consegui falar/);
    expect((screen.getByLabelText('Seu nome') as HTMLInputElement).value).toBe('Bia');
    expect((screen.getByLabelText(/E-mail/) as HTMLInputElement).value).toBe('bia@exemplo.com');
    expect((screen.getByRole('radio', { name: 'Avatar 5' }) as HTMLInputElement).checked).toBe(true);
    expect(submit().disabled).toBe(false);
  });

  test('depois do cadastro mostra o link de volta, com copiar e salvar no WhatsApp', async () => {
    const user = open('/entrar');
    await fill(user, { name: '  Bia  ' });
    await user.click(submit());
    expect(await screen.findByText(LINK)).toBeTruthy();
    expect(api.register).toHaveBeenCalledWith('certa', 'Bia', 'bia@exemplo.com', 5);
    expect(localStorage.getItem('convite-chave')).toBeNull();

    const zap = screen.getByRole('link', { name: 'Salvar no meu WhatsApp' }).getAttribute('href')!;
    expect(zap.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(zap)).toContain(LINK);

    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(await navigator.clipboard.readText()).toBe(LINK);
    expect(await screen.findByRole('button', { name: 'Link copiado!' })).toBeTruthy();

    vi.mocked(api.getMe).mockResolvedValue(BIA);
    await user.click(screen.getByRole('link', { name: 'Ver o convite' }));
    expect(await screen.findByTestId('pagina-convite')).toBeTruthy();
  });

  test('sem chave guardada, /entrar pede o link', async () => {
    localStorage.clear();
    open('/entrar');
    expect(await screen.findByText(/Abra o link do convite/)).toBeTruthy();
  });
});

describe('link de volta', () => {
  test('recupera o perfil e abre o convite', async () => {
    vi.mocked(api.claimReturn).mockResolvedValue();
    vi.mocked(api.getMe).mockResolvedValue(BIA);
    open('/voltar#t=segredo');
    expect(await screen.findByTestId('pagina-convite')).toBeTruthy();
    expect(api.claimReturn).toHaveBeenCalledWith('segredo');
  });

  test('link inválido explica o problema', async () => {
    vi.mocked(api.claimReturn).mockRejectedValue(new api.ApiError('Link de volta inválido.'));
    open('/voltar#t=velho');
    expect(await screen.findByText('Link de volta inválido.')).toBeTruthy();
  });

  test('link sem o código não tenta entrar', async () => {
    open('/voltar');
    await waitFor(() => expect(screen.getByText(/link está incompleto/i)).toBeTruthy());
    expect(api.claimReturn).not.toHaveBeenCalled();
  });
});
