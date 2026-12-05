import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

export type Guest = { id: string; name: string; avatar: number; isAdmin: boolean };

/** Erro com mensagem pronta para mostrar na tela. */
export class ApiError extends Error {}

const OFFLINE = 'Não consegui falar com a festa agora. Confira sua internet e tente de novo. Se continuar assim, avise a aniversariante.';

type Failure = { code?: string; message?: string; status?: number };

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha errados.',
  mfa_verification_failed: 'Código errado. Confira no aplicativo e tente de novo.',
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const e = (error ?? {}) as Failure;
  // P0001: mensagem escrita pelas funções do banco, já em português
  if (e.code === 'P0001' && e.message) return new ApiError(e.message);
  if (e.code && AUTH_MESSAGES[e.code]) return new ApiError(AUTH_MESSAGES[e.code]);
  if (e.status === 429) return new ApiError('Muita gente entrando ao mesmo tempo nessa rede. Espere uns minutos e tente de novo.');
  console.error(error);
  return new ApiError(OFFLINE);
}

export async function call<T>(work: (db: SupabaseClient) => Promise<T>): Promise<T> {
  try {
    return await work(getSupabase());
  } catch (error) {
    throw toApiError(error);
  }
}

export async function unwrap<T>(request: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw error;
  return data as T;
}

async function hasSession(db: SupabaseClient) {
  const { data, error } = await db.auth.getSession();
  if (error) throw error;
  return data.session !== null;
}

let signingIn: Promise<void> | undefined;

/** A sessão anônima só nasce no cadastro ou no retorno, nunca em uma visita. */
function ensureSession(db: SupabaseClient) {
  return (signingIn ??= (async () => {
    if (await hasSession(db)) return;
    const { error } = await db.auth.signInAnonymously();
    if (error) throw error;
  })().finally(() => { signingIn = undefined; }));
}

export function getMe(): Promise<Guest | null> {
  return call(async (db) => {
    if (!(await hasSession(db))) return null;
    const id = await unwrap<string | null>(db.rpc('current_guest_id'));
    if (!id) return null;
    const [guest, isAdmin] = await Promise.all([
      unwrap(db.from('guests').select('id, name, avatar').eq('id', id).single()),
      unwrap<boolean>(db.rpc('is_admin')),
    ]);
    return { ...(guest as Omit<Guest, 'isAdmin'>), isAdmin };
  });
}

export function checkKey(key: string): Promise<boolean> {
  return call((db) => unwrap<boolean>(db.rpc('check_invite_key', { p_key: key })));
}

export function register(key: string, name: string, email: string, avatar: number): Promise<{ returnLink: string }> {
  return call(async (db) => {
    await ensureSession(db);
    const token = await unwrap<string>(db.rpc('register_guest', { p_key: key, p_name: name, p_email: email, p_avatar: avatar }));
    return { returnLink: `${location.origin}/voltar#t=${token}` };
  });
}

export function claimReturn(token: string): Promise<void> {
  return call(async (db) => {
    await ensureSession(db);
    await unwrap(db.rpc('claim_return_token', { p_token: token }));
  });
}

export type EventContent = { infoLines: string[]; allowed: string[]; forbidden: string[] };
export type Choice = 'sim' | 'talvez' | 'nao';

export function getEvent(): Promise<EventContent> {
  return call((db) => unwrap<EventContent>(db.rpc('get_event')));
}

export function getMyRsvp(): Promise<Choice | null> {
  return call(async (db) => {
    // a administradora enxerga todas as respostas, por isso o filtro é obrigatório
    const id = await unwrap<string>(db.rpc('current_guest_id'));
    const row = await unwrap<{ choice: Choice } | null>(db.from('rsvps').select('choice').eq('guest_id', id).maybeSingle());
    return row?.choice ?? null;
  });
}

export function setRsvp(choice: Choice): Promise<void> {
  return call(async (db) => {
    await unwrap(db.rpc('set_rsvp', { p_choice: choice }));
  });
}
