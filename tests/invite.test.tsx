// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../src/App';
import * as api from '../src/lib/api';

vi.mock('../src/lib/api', async (original) => ({
  ...(await original<typeof import('../src/lib/api')>()),
  getMe: vi.fn(),
  checkKey: vi.fn(),
  getEvent: vi.fn(),
  getMyRsvp: vi.fn(),
  setRsvp: vi.fn(),
  listPhotos: vi.fn(),
}));

// textos fictícios: os verdadeiros ficam só no banco
const EVENT = { infoLines: ['Dia tal no lugar tal.', 'Observação do convite.'], allowed: ['Dançar'], forbidden: ['Reclamar'] };
const YES = 'Presença confirmada';
const MAYBE = 'Vou pensar';
const NO = 'Não vou (odeio alegria e filhotes)';
const CALL = /Agora que você já decidiu\.\.\. me ajuda aqui a eternizar umas lembranças\?/;

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-05T12:00:00-03:00'));
  window.scrollTo = () => {};
  vi.mocked(api.getMe).mockResolvedValue({ id: '1', name: 'Bia', avatar: 5, isAdmin: false });
  vi.mocked(api.checkKey).mockResolvedValue(false);
  vi.mocked(api.getEvent).mockResolvedValue(EVENT);
  vi.mocked(api.getMyRsvp).mockResolvedValue(null);
  vi.mocked(api.setRsvp).mockResolvedValue();
  vi.mocked(api.listPhotos).mockResolvedValue([]);
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as any;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const open = (path = '/convite') => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return user;
};
const option = async (name: string) => (await screen.findByRole('radio', { name })) as HTMLInputElement;
const confirm = () => screen.getByRole('button', { name: /Confirmar resposta|Salvando/ }) as HTMLButtonElement;

describe('convite', () => {
  test('mostra a frase em arco e as informações do banco', async () => {
    open();
    expect(await screen.findByText('Dia tal no lugar tal.')).toBeTruthy();
    expect(screen.getByText('Observação do convite.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'MEU PRESENTE É SUA PRESENÇA!' })).toBeTruthy();
  });

  test('sem sessão, o convite não abre nem pede os textos', async () => {
    vi.mocked(api.getMe).mockResolvedValue(null);
    open();
    expect(await screen.findByText(/Abra o link do convite/)).toBeTruthy();
    expect(api.getEvent).not.toHaveBeenCalled();
  });

  test('falha ao carregar permite tentar de novo', async () => {
    vi.mocked(api.getEvent).mockRejectedValueOnce(new api.ApiError('Não consegui falar com a festa agora.'));
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Dia tal no lugar tal.')).toBeTruthy();
  });

  test.each([
    ['2026-12-05T12:00:00-03:00', 'Faltam 7 dias'],
    ['2026-12-11T23:00:00-03:00', 'Falta 1 dia'],
    ['2026-12-12T00:30:00-03:00', 'É hoje!'],
  ])('em %s o topo mostra "%s"', async (now, text) => {
    vi.setSystemTime(new Date(now));
    open();
    expect(await screen.findByText(text)).toBeTruthy();
  });

  test('depois de 12/12 a contagem some', async () => {
    vi.setSystemTime(new Date('2026-12-13T09:00:00-03:00'));
    open();
    await screen.findByText('Dia tal no lugar tal.');
    expect(screen.queryByText(/Falta|É hoje/)).toBeNull();
  });
});

describe('confirmação', () => {
  test('três opções com os rótulos combinados', async () => {
    open();
    await option(YES);
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([YES, MAYBE, NO]);
  });

  test('nada é gravado antes de confirmar', async () => {
    const user = open();
    await user.click(await option(NO));
    await user.click(await option(YES));
    expect(api.setRsvp).not.toHaveBeenCalled();
    await user.click(confirm());
    expect(api.setRsvp).toHaveBeenCalledTimes(1);
    expect(api.setRsvp).toHaveBeenCalledWith('sim');
  });

  test('sem escolher não dá para confirmar', async () => {
    open();
    await option(YES);
    expect(confirm().disabled).toBe(true);
  });

  test('resposta salva vem marcada e pode mudar', async () => {
    vi.mocked(api.getMyRsvp).mockResolvedValue('talvez');
    const user = open();
    expect((await option(MAYBE)).checked).toBe(true);
    await user.click(await option(NO));
    await user.click(confirm());
    expect(api.setRsvp).toHaveBeenCalledWith('nao');
  });

  test('falha ao salvar mantém a escolha e explica', async () => {
    vi.mocked(api.setRsvp).mockRejectedValue(new api.ApiError('Não consegui falar com a festa agora.'));
    const user = open();
    await user.click(await option(YES));
    await user.click(confirm());
    expect((await screen.findByRole('alert')).textContent).toMatch(/Não consegui/);
    expect((await option(YES)).checked).toBe(true);
    expect(screen.queryByText(CALL)).toBeNull();
  });

  test('depois de confirmar vem a chamada para as fotos, e pular leva às fotos', async () => {
    const user = open();
    await user.click(await option(YES));
    await user.click(confirm());
    expect(await screen.findByText(CALL)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Enviar uma foto' }).getAttribute('href')).toBe('/enviar');
    await user.click(screen.getByRole('button', { name: 'Agora não' }));
    expect(await screen.findByRole('tab', { name: 'Antes do evento' })).toBeTruthy();
    expect(screen.queryByText(CALL)).toBeNull();
  });
});

describe('regulamento e navegação', () => {
  test('lista o que pode e o que não pode', async () => {
    open('/regras');
    expect(await screen.findByRole('heading', { name: 'Regulamento oficial da bagunça' })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Permitido' }).textContent).toBe('Dançar');
    expect(screen.getByRole('list', { name: 'Não permitido' }).textContent).toBe('Reclamar');
  });

  test('só a administradora tem o atalho para o painel', async () => {
    vi.mocked(api.getMe).mockResolvedValue({ id: '1', name: 'Bia', avatar: 0, isAdmin: true });
    open();
    expect((await screen.findByRole('link', { name: 'Painel' })).getAttribute('href')).toBe('/admin');
    cleanup();
    vi.mocked(api.getMe).mockResolvedValue({ id: '2', name: 'Rafa', avatar: 3, isAdmin: false });
    open();
    await screen.findByRole('link', { name: 'Regras' });
    expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
  });

  test('a navegação inferior leva do convite às regras', async () => {
    const user = open();
    await user.click(await screen.findByRole('link', { name: 'Regras' }));
    expect(await screen.findByText('Dançar')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Regras' }).getAttribute('aria-current')).toBe('page');
    expect(api.getMe).toHaveBeenCalledTimes(1);
  });
});
