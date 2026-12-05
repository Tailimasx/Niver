import type { SupabaseClient } from '@supabase/supabase-js';
import type { PreparedImage } from './image';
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

export type Category = 'antes' | 'evento';

const SEND_FAILED = 'Não consegui enviar a foto. Confira sua internet e tente de novo: a foto e a legenda continuam aqui.';
const bucket = (db: SupabaseClient) => db.storage.from('photos');

export function uploadPhoto(input: PreparedImage & { caption: string; category: Category }): Promise<void> {
  return call(async (db) => {
    const guest = await unwrap<string>(db.rpc('current_guest_id'));
    const id = crypto.randomUUID();
    const files: [string, Blob][] = [
      [`${guest}/${id}.${input.ext}`, input.full],
      [`${guest}/${id}_thumb.${input.ext}`, input.thumb],
    ];
    const sent: string[] = [];
    let registering = false;
    try {
      for (const [path, blob] of files) {
        await unwrap(bucket(db).upload(path, blob, { contentType: blob.type || `image/${input.ext === 'jpg' ? 'jpeg' : 'webp'}`, cacheControl: '31536000' }));
        sent.push(path);
      }
      registering = true;
      await unwrap(db.rpc('create_photo', {
        p_id: id, p_ext: input.ext, p_caption: input.caption, p_category: input.category, p_width: input.width, p_height: input.height,
      }));
    } catch (error) {
      // a resposta pode ter se perdido depois de gravar: só apaga os arquivos se o registro comprovadamente saiu
      const safe = !registering || !(await db.from('photos').delete().eq('id', id)).error;
      if (safe && sent.length) await bucket(db).remove(sent);
      const known = toApiError(error);
      throw known.message === OFFLINE ? new ApiError(SEND_FAILED) : known;
    }
  });
}

export function deletePhoto(id: string): Promise<void> {
  return call(async (db) => {
    const { path, thumb_path } = await unwrap<{ path: string; thumb_path: string }>(
      db.from('photos').select('path, thumb_path').eq('id', id).single());
    // o registro sai primeiro: sobrar um arquivo solto é melhor que uma foto quebrada na galeria
    await unwrap(db.from('photos').delete().eq('id', id));
    await unwrap(bucket(db).remove([path, thumb_path]));
  });
}

export type Photo = {
  id: string;
  url: string;
  thumbUrl: string;
  caption: string;
  category: Category;
  author: { id: string; name: string; avatar: number };
  counts: Record<string, number>;
  mine: string[];
  comments: number;
};

type PhotoRow = Pick<Photo, 'id' | 'category' | 'author'> & {
  caption: string | null;
  path: string;
  thumb_path: string;
  reactions: { guest_id: string; emoji: string }[];
  comments: { count: number }[];
};

const LINK_SECONDS = 6 * 60 * 60;

export function listPhotos(category: Category | 'todas'): Promise<Photo[]> {
  return call(async (db) => {
    let query = db.from('photos')
      .select('id, caption, category, path, thumb_path, author:guests!photos_guest_id_fkey(id, name, avatar), reactions(guest_id, emoji), comments(count)')
      .order('created_at', { ascending: false });
    if (category !== 'todas') query = query.eq('category', category);
    const [rows, me] = await Promise.all([unwrap<PhotoRow[]>(query), unwrap<string>(db.rpc('current_guest_id'))]);
    if (!rows.length) return [];
    // o bucket é privado: cada visita recebe endereços temporários
    const links = await unwrap<{ path: string | null; signedUrl: string }[]>(
      bucket(db).createSignedUrls(rows.flatMap((r) => [r.path, r.thumb_path]), LINK_SECONDS));
    const url = new Map(links.map((l) => [l.path, l.signedUrl]));
    return rows.map((r) => {
      const counts: Record<string, number> = {};
      for (const { emoji } of r.reactions) counts[emoji] = (counts[emoji] ?? 0) + 1;
      return {
        id: r.id, category: r.category, author: r.author, counts,
        caption: r.caption ?? '',
        url: url.get(r.path) ?? '',
        thumbUrl: url.get(r.thumb_path) ?? '',
        mine: r.reactions.filter((x) => x.guest_id === me).map((x) => x.emoji),
        comments: r.comments?.[0]?.count ?? 0,
      };
    });
  });
}

export function setReaction(photoId: string, emoji: string, on: boolean): Promise<void> {
  return call(async (db) => {
    await unwrap(db.rpc('set_reaction', { p_photo: photoId, p_emoji: emoji, p_on: on }));
  });
}

export type Comment = { id: string; body: string; author: { id: string; name: string; avatar: number } };

const COMMENT_FIELDS = 'id, body, author:guests!comments_guest_id_fkey(id, name, avatar)';

export function listComments(photoId: string): Promise<Comment[]> {
  return call((db) => unwrap<Comment[]>(
    db.from('comments').select(COMMENT_FIELDS).eq('photo_id', photoId).order('created_at')));
}

/** Uma requisição só: se uma segunda falhasse, o comentário já gravado pareceria perdido e seria repetido. */
export function addComment(photoId: string, body: string, author: Comment['author']): Promise<Comment> {
  return call(async (db) => {
    const row = await unwrap<{ id: string; body: string }>(db.rpc('add_comment', { p_photo: photoId, p_body: body }).single());
    return { id: row.id, body: row.body, author };
  });
}

export function deleteComment(id: string): Promise<void> {
  return call(async (db) => {
    const gone = await unwrap<unknown[]>(db.from('comments').delete().eq('id', id).select('id'));
    if (!gone.length) throw new ApiError('Não deu para excluir esse comentário.');
  });
}
