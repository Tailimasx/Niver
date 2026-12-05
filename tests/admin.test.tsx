// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as admin from '../src/lib/adminApi';
import { ApiError } from '../src/lib/api';

vi.mock('../src/lib/adminApi', () => ({
  adminStatus: vi.fn(), signIn: vi.fn(), startEnroll: vi.fn(), verifyCode: vi.fn(), signOut: vi.fn(),
  listGuests: vi.fn(), setBlocked: vi.fn(), removeGuest: vi.fn(), newReturnLink: vi.fn(), newInviteLink: vi.fn(),
}));

const guest = (id: string, name: string, over: Partial<admin.AdminGuest> = {}): admin.AdminGuest =>
  ({ id, name, avatar: 3, email: `${id}@exemplo.com`, choice: null, blocked: false, duplicateEmail: false, ...over });
const LIST = [
  guest('a', 'Ana', { choice: 'sim' }),
  guest('b', 'Bia', { choice: 'sim', duplicateEmail: true }),
  guest('c', 'Caio', { choice: 'talvez', duplicateEmail: true }),
  guest('d', 'Duda', { choice: 'nao' }),
  guest('e', 'Edu'),
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(admin.adminStatus).mockResolvedValue('admin');
  vi.mocked(admin.listGuests).mockResolvedValue(LIST);
});
afterEach(cleanup);

const open = () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={['/admin']}><App /></MemoryRouter>);
  return user;
};
const card = async (name: string) => within((await screen.findByRole('heading', { name })).closest('li')!);

describe('acesso', () => {
  test.each(['login', 'code', 'enroll'] as const)('sem o segundo fator (%s) nenhuma lista é pedida', async (status) => {
    vi.mocked(admin.adminStatus).mockResolvedValue(status);
    vi.mocked(admin.startEnroll).mockResolvedValue({ factorId: 'f', qr: 'data:image/svg+xml,x', secret: 'ABC' });
    open();
    expect(await screen.findByRole('heading', { name: 'Meu painel' })).toBeTruthy();
    expect(admin.listGuests).not.toHaveBeenCalled();
  });

  test('primeiro acesso: senha, cadastro do autenticador e código', async () => {
    vi.mocked(admin.adminStatus).mockResolvedValueOnce('login').mockResolvedValueOnce('enroll').mockResolvedValue('admin');
    vi.mocked(admin.startEnroll).mockResolvedValue({ factorId: 'f1', qr: 'data:image/svg+xml,qr', secret: 'SEGREDO123' });
    const user = open();
    await user.type(await screen.findByLabelText('E-mail'), 'eu@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-forte');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(admin.signIn).toHaveBeenCalledWith('eu@exemplo.com', 'senha-forte');
    expect(await screen.findByText('SEGREDO123')).toBeTruthy();
    expect(screen.getByRole('img', { name: /QR code/ }).getAttribute('src')).toBe('data:image/svg+xml,qr');
    await user.type(screen.getByLabelText('Código de 6 dígitos'), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar código' }));
    expect(admin.verifyCode).toHaveBeenCalledWith('123456', 'f1');
    expect(await screen.findByRole('heading', { name: 'Ana' })).toBeTruthy();
  });

  test('senha errada explica e fica na tela', async () => {
    vi.mocked(admin.adminStatus).mockResolvedValue('login');
    vi.mocked(admin.signIn).mockRejectedValue(new ApiError('E-mail ou senha errados.'));
    const user = open();
    await user.type(await screen.findByLabelText('E-mail'), 'eu@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('E-mail ou senha errados.');
  });
});

describe('convidados e respostas', () => {
  test('totais por resposta batem com a lista', async () => {
    open();
    await screen.findByRole('heading', { name: 'Ana' });
    const totals = screen.getByRole('list', { name: 'Totais' }).textContent;
    expect(totals).toBe('5convidados2confirmados1vão pensar1não vão1sem resposta');
    expect((await card('Ana')).getByText('a@exemplo.com')).toBeTruthy();
    expect((await card('Duda')).getByText('Não vai')).toBeTruthy();
    expect((await card('Edu')).getByText('Sem resposta')).toBeTruthy();
  });

  test('e-mail repetido é sinalizado', async () => {
    open();
    expect((await card('Bia')).getByText('E-mail repetido')).toBeTruthy();
    expect((await card('Ana')).queryByText('E-mail repetido')).toBeNull();
  });

  test('remover pede confirmação', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const user = open();
    await user.click((await card('Ana')).getByRole('button', { name: 'Remover' }));
    expect(ask).toHaveBeenCalled();
    expect(admin.removeGuest).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    await user.click((await card('Ana')).getByRole('button', { name: 'Remover' }));
    expect(admin.removeGuest).toHaveBeenCalledWith('a');
    expect(admin.listGuests).toHaveBeenCalledTimes(2);
  });

  test('bloquear e desbloquear', async () => {
    vi.mocked(admin.listGuests).mockResolvedValue([guest('a', 'Ana', { blocked: true }), guest('b', 'Bia')]);
    const user = open();
    await user.click((await card('Ana')).getByRole('button', { name: 'Desbloquear' }));
    expect(admin.setBlocked).toHaveBeenCalledWith('a', false);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await user.click((await card('Bia')).getByRole('button', { name: 'Bloquear' }));
    expect(admin.setBlocked).toHaveBeenCalledWith('b', true);
  });

  test('gera link de volta para um convidado', async () => {
    vi.mocked(admin.newReturnLink).mockResolvedValue('https://x.test/voltar#t=novo');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const user = open();
    await user.click((await card('Ana')).getByRole('button', { name: 'Novo link de volta' }));
    expect(await screen.findByText('https://x.test/voltar#t=novo')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(await navigator.clipboard.readText()).toBe('https://x.test/voltar#t=novo');
  });

  test('trocar o link do convite pede confirmação', async () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    vi.mocked(admin.newInviteLink).mockResolvedValue('https://x.test/#k=nova');
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Gerar novo link do convite' }));
    expect(admin.newInviteLink).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Gerar novo link do convite' }));
    expect(await screen.findByText('https://x.test/#k=nova')).toBeTruthy();
  });
});
