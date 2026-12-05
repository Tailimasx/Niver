import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, call, unwrap, type Choice } from './api';

/** O que falta para o painel abrir. Quem decide o acesso de verdade é o banco. */
export type AdminStatus = 'login' | 'enroll' | 'code' | 'admin';
export type Enrollment = { factorId: string; qr: string; secret: string };
export type AdminGuest = {
  id: string;
  name: string;
  avatar: number;
  email: string;
  choice: Choice | null;
  blocked: boolean;
  duplicateEmail: boolean;
};

export function adminStatus(): Promise<AdminStatus> {
  return call(async (db) => {
    const { session } = await unwrap<{ session: { user: { id: string; is_anonymous?: boolean } } | null }>(db.auth.getSession());
    if (!session || session.user.is_anonymous) return 'login';
    const own = await unwrap<unknown[]>(db.from('admins').select('auth_uid').eq('auth_uid', session.user.id));
    if (!own.length) {
      await db.auth.signOut();
      throw new ApiError('Essa conta não é a administradora.');
    }
    const { currentLevel } = await unwrap<{ currentLevel: string | null }>(db.auth.mfa.getAuthenticatorAssuranceLevel());
    if (currentLevel === 'aal2') return 'admin';
    return (await verifiedFactor(db)) ? 'code' : 'enroll';
  });
}

async function verifiedFactor(db: SupabaseClient) {
  const { totp } = await unwrap<{ totp: { id: string }[] }>(db.auth.mfa.listFactors());
  return totp[0]?.id;
}

export function signIn(email: string, password: string): Promise<void> {
  return call(async (db) => {
    await unwrap(db.auth.signInWithPassword({ email, password }));
  });
}

export function signOut(): Promise<void> {
  return call(async (db) => {
    const { error } = await db.auth.signOut();
    if (error) throw error;
  });
}

let enrolling: Promise<Enrollment> | undefined;

export function startEnroll(): Promise<Enrollment> {
  return (enrolling ??= call(async (db) => {
    // uma tentativa abandonada deixa um fator sem verificar, que impede cadastrar outro
    const { all } = await unwrap<{ all: { id: string; status: string }[] }>(db.auth.mfa.listFactors());
    for (const factor of all.filter((f) => f.status !== 'verified')) await unwrap(db.auth.mfa.unenroll({ factorId: factor.id }));
    const data = await unwrap<{ id: string; totp: { qr_code: string; secret: string } }>(db.auth.mfa.enroll({ factorType: 'totp' }));
    return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
  }).finally(() => { enrolling = undefined; }));
}

export function verifyCode(code: string, factorId?: string): Promise<void> {
  return call(async (db) => {
    const id = factorId ?? (await verifiedFactor(db));
    if (!id) throw new ApiError('Cadastre o aplicativo autenticador primeiro.');
    await unwrap(db.auth.mfa.challengeAndVerify({ factorId: id, code }));
  });
}

export function listGuests(): Promise<AdminGuest[]> {
  return call(async (db) => {
    const [guests, contacts, answers] = await Promise.all([
      unwrap<{ id: string; name: string; avatar: number; blocked: boolean }[]>(
        db.from('guests').select('id, name, avatar, blocked').order('created_at')),
      unwrap<{ guest_id: string; email: string }[]>(db.from('guest_private').select('guest_id, email')),
      unwrap<{ guest_id: string; choice: Choice }[]>(db.from('rsvps').select('guest_id, choice')),
    ]);
    const email = new Map(contacts.map((c) => [c.guest_id, c.email]));
    const choice = new Map(answers.map((a) => [a.guest_id, a.choice]));
    const uses = new Map<string, number>();
    for (const c of contacts) uses.set(c.email.toLowerCase(), (uses.get(c.email.toLowerCase()) ?? 0) + 1);
    // o avatar 0 é só da aniversariante
    return guests.filter((g) => g.avatar !== 0).map((g) => {
      const address = email.get(g.id) ?? '';
      return { ...g, email: address, choice: choice.get(g.id) ?? null, duplicateEmail: (uses.get(address.toLowerCase()) ?? 0) > 1 };
    });
  });
}

export function setBlocked(id: string, blocked: boolean): Promise<void> {
  return call(async (db) => {
    await unwrap(db.from('guests').update({ blocked }).eq('id', id));
  });
}

export function removeGuest(id: string): Promise<void> {
  return call(async (db) => {
    // apagar o cadastro não apaga os arquivos: eles saem primeiro
    const folder = db.storage.from('photos');
    const files = await unwrap<{ name: string }[]>(folder.list(id, { limit: 200 }));
    if (files.length) await unwrap(folder.remove(files.map((f) => `${id}/${f.name}`)));
    await unwrap(db.from('guests').delete().eq('id', id));
  });
}

export function newReturnLink(id: string): Promise<string> {
  return call(async (db) => {
    const token = await unwrap<string>(db.rpc('admin_new_return_token', { p_guest: id }));
    return `${location.origin}/voltar#t=${token}`;
  });
}

export function newInviteLink(): Promise<string> {
  return call(async (db) => {
    const key = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
    await unwrap(db.rpc('admin_set_invite_key', { p_key: key }));
    return `${location.origin}/#k=${key}`;
  });
}
