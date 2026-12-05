import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createDb, KEY } from './setup';

let t: Awaited<ReturnType<typeof createDb>>;
beforeEach(async () => { t = await createDb(); });
afterEach(() => t.db.close());

const register = `select register_guest($1, $2, $3, $4)`;
const photo = `select * from create_photo($1, 'webp', $2, $3, 800, 600)`;
const count = async (table: string) => Number((await t.db.query<{ n: string }>(`select count(*) n from ${table}`)).rows[0].n);

describe('entrada', () => {
  test('chave errada não cadastra ninguém', async () => {
    await expect(t.session().run(register, ['errada', 'Bia', 'bia@exemplo.com', 3])).rejects.toThrow(/convite/i);
    expect(await count('guests')).toBe(0);
    expect(await t.session(null).value(`select check_invite_key('errada')`)).toBe(false);
    expect(await t.session(null).value(`select check_invite_key($1)`, [KEY])).toBe(true);
  });

  test('cadastrar duas vezes na mesma sessão mantém um convidado', async () => {
    const s = t.session();
    await s.run(register, [KEY, 'Bia', 'bia@exemplo.com', 3]);
    await s.run(register, [KEY, 'Bia', 'bia@exemplo.com', 3]);
    expect(await count('guests')).toBe(1);
  });

  test.each([
    ['avatar da aniversariante', 'Bia', 'bia@exemplo.com', 0],
    ['avatar inexistente', 'Bia', 'bia@exemplo.com', 13],
    ['nome vazio', '   ', 'bia@exemplo.com', 3],
    ['nome longo demais', 'a'.repeat(41), 'bia@exemplo.com', 3],
    ['e-mail sem formato', 'Bia', 'bia', 3],
  ])('recusa %s', async (_, name, email, avatar) => {
    await expect(t.session().run(register, [KEY, name, email, avatar])).rejects.toThrow();
    expect(await count('guests')).toBe(0);
  });

  test('o link de volta devolve o mesmo perfil em outro navegador', async () => {
    const bia = await t.guest();
    const other = t.session();
    expect(await other.value(`select claim_return_token($1)`, [bia.token])).toBe(bia.id);
    expect(await other.value(`select current_guest_id()`)).toBe(bia.id);
    expect(await count('guests')).toBe(1);
  });

  test('link de volta antigo deixa de valer quando a administradora gera outro', async () => {
    const bia = await t.guest();
    const adm = await t.admin();
    const fresh = await adm.value<string>(`select admin_new_return_token($1)`, [bia.id]);
    await expect(t.session().run(`select claim_return_token($1)`, [bia.token])).rejects.toThrow();
    expect(await t.session().value(`select claim_return_token($1)`, [fresh])).toBe(bia.id);
  });
});

describe('quem não pode ler', () => {
  test('sem cadastro não há evento, convidados, fotos nem respostas', async () => {
    const bia = await t.guest();
    await bia.run(`select set_rsvp('sim')`);
    await bia.run(photo, [randomUUID(), 'oi', 'antes']);
    const stranger = t.session();
    await expect(stranger.run(`select get_event()`)).rejects.toThrow();
    for (const table of ['guests', 'photos', 'rsvps', 'guest_private']) {
      expect(await stranger.rows(`select * from ${table}`), table).toHaveLength(0);
    }
    await expect(t.session(null).run(`select * from guests`)).rejects.toThrow(/permission/i);
    await expect(stranger.run(`select * from settings`)).rejects.toThrow(/permission/i);
  });

  test('convidado bloqueado perde o acesso, inclusive pelo link de volta', async () => {
    const bia = await t.guest();
    const adm = await t.admin();
    await adm.run(`update guests set blocked = true where id = $1`, [bia.id]);
    await expect(bia.run(`select get_event()`)).rejects.toThrow();
    expect(await bia.rows(`select * from guests`)).toHaveLength(0);
    await expect(t.session().run(`select claim_return_token($1)`, [bia.token])).rejects.toThrow();
    await expect(bia.run(register, [KEY, 'Bia', 'bia@exemplo.com', 3])).rejects.toThrow();
  });

  test('convidado lê o evento e vê nomes, mas nunca e-mail ou resposta alheia', async () => {
    const bia = await t.guest('Bia');
    const rafa = await t.guest('Rafa');
    await rafa.run(`select set_rsvp('sim')`);
    expect(await bia.value(`select get_event()`)).toHaveProperty('infoLines');
    expect(await bia.rows(`select name, avatar from guests`)).toHaveLength(2);
    expect(await bia.rows(`select * from guest_private`)).toHaveLength(0);
    expect(await bia.rows(`select * from rsvps`)).toHaveLength(0);
  });
});

describe('quem não pode escrever', () => {
  test('convidado não muda nem apaga foto de outra pessoa, mas apaga a própria', async () => {
    const bia = await t.guest('Bia');
    const rafa = await t.guest('Rafa');
    const id = randomUUID();
    await rafa.run(photo, [id, 'minha', 'antes']);
    expect((await bia.run(`delete from photos where id = $1`, [id])).affectedRows).toBe(0);
    await expect(bia.run(`update photos set caption = 'x' where id = $1`, [id]).then((r) => r.affectedRows)).resolves.toBe(0);
    expect((await rafa.run(`delete from photos where id = $1`, [id])).affectedRows).toBe(1);
  });

  test('convidado não se promove nem escreve direto nas tabelas', async () => {
    const bia = await t.guest();
    await expect(bia.run(`insert into admins values ($1, $2)`, [bia.uid, bia.id])).rejects.toThrow(/permission/i);
    await expect(bia.run(`insert into photos (id, guest_id, path, thumb_path, category, width, height) values (gen_random_uuid(), $1, 'a', 'b', 'evento', 1, 1)`, [bia.id])).rejects.toThrow(/permission/i);
    expect((await bia.run(`update guests set blocked = false, name = 'x'`)).affectedRows).toBe(0);
    await expect(bia.run(`select admin_set_invite_key($1)`, ['x'.repeat(30)])).rejects.toThrow();
    await expect(bia.run(`select admin_new_return_token($1)`, [bia.id])).rejects.toThrow();
  });

  test('administradora só tem poderes com a verificação em duas etapas', async () => {
    const bia = await t.guest();
    const weak = await t.admin('aal1');
    expect(await weak.value(`select is_admin()`)).toBe(false);
    expect(await weak.rows(`select * from guest_private`)).toHaveLength(0);
    const strong = await t.admin('aal2');
    expect(await strong.value(`select is_admin()`)).toBe(true);
    expect(await strong.rows(`select email from guest_private`)).toEqual([{ email: 'Bia@exemplo.com' }]);
    expect((await strong.run(`delete from guests where id = $1`, [bia.id])).affectedRows).toBe(1);
  });

  test('administradora troca a chave do convite', async () => {
    const adm = await t.admin();
    const fresh = 'nova-chave-de-convite-987654321';
    await adm.run(`select admin_set_invite_key($1)`, [fresh]);
    expect(await t.session(null).value(`select check_invite_key($1)`, [KEY])).toBe(false);
    expect(await t.session(null).value(`select check_invite_key($1)`, [fresh])).toBe(true);
  });
});

describe('resposta, reações e fotos', () => {
  test('uma resposta por convidado, que pode mudar', async () => {
    const bia = await t.guest();
    await bia.run(`select set_rsvp('sim')`);
    await bia.run(`select set_rsvp('nao')`);
    expect(await bia.rows(`select choice from rsvps`)).toEqual([{ choice: 'nao' }]);
    await expect(bia.run(`select set_rsvp('quem sabe')`)).rejects.toThrow();
  });

  test('reação repetida não duplica e pode ser desfeita', async () => {
    const bia = await t.guest();
    const id = randomUUID();
    await bia.run(photo, [id, null, 'antes']);
    for (const emoji of ['😂', '❤️', '🔥', '🥰', '😢', '🤣']) await bia.run(`select set_reaction($1, $2, true)`, [id, emoji]);
    await bia.run(`select set_reaction($1, '🔥', true)`, [id]);
    expect(await count('reactions')).toBe(6);
    await bia.run(`select set_reaction($1, '🔥', false)`, [id]);
    expect(await count('reactions')).toBe(5);
    await expect(bia.run(`select set_reaction($1, '💩', true)`, [id])).rejects.toThrow();
  });

  test.each([
    ['2026-12-11T23:59:00-03:00', 'evento', 'antes'],
    ['2026-12-12T00:00:00-03:00', null, 'evento'],
    ['2026-12-14T10:00:00-03:00', 'antes', 'antes'],
  ])('em %s, pedindo %s, a categoria gravada é %s', async (now, asked, saved) => {
    await t.setNow(now);
    const bia = await t.guest();
    expect((await bia.rows(photo, [randomUUID(), null, asked]))[0].category).toBe(saved);
  });

  test('envio repetido da mesma foto cria um registro só, no caminho do próprio convidado', async () => {
    const bia = await t.guest();
    const id = randomUUID();
    await bia.run(photo, [id, '  oi  ', 'antes']);
    const [again] = await bia.rows(photo, [id, 'oi', 'antes']);
    expect(await count('photos')).toBe(1);
    expect(again).toMatchObject({ caption: 'oi', path: `${bia.id}/${id}.webp`, thumb_path: `${bia.id}/${id}_thumb.webp` });
    const rafa = await t.guest('Rafa');
    await expect(rafa.run(photo, [id, null, 'antes'])).rejects.toThrow();
  });

  test('legenda de 250 passa, de 251 não', async () => {
    const bia = await t.guest();
    await bia.run(photo, [randomUUID(), 'a'.repeat(250), 'antes']);
    await expect(bia.run(photo, [randomUUID(), 'a'.repeat(251), 'antes'])).rejects.toThrow();
  });

  test('a 51ª foto é recusada', async () => {
    const bia = await t.guest();
    for (let i = 0; i < 50; i++) await bia.run(photo, [randomUUID(), null, 'antes']);
    await expect(bia.run(photo, [randomUUID(), null, 'antes'])).rejects.toThrow(/50/);
  });
});

describe('arquivos', () => {
  const put = `insert into storage.objects (bucket_id, name) values ('photos', $1)`;

  test('o bucket é privado, de até 2 MB, só WebP e JPEG', async () => {
    const { rows } = await t.db.query(`select public, file_size_limit::int as size, allowed_mime_types as types from storage.buckets where id = 'photos'`);
    expect(rows[0]).toEqual({ public: false, size: 2097152, types: ['image/webp', 'image/jpeg'] });
  });

  test('cada convidado só envia e apaga na própria pasta', async () => {
    const bia = await t.guest('Bia');
    const rafa = await t.guest('Rafa');
    const mine = `${bia.id}/${randomUUID()}.webp`;
    await bia.run(put, [mine]);
    await expect(rafa.run(put, [`${bia.id}/${randomUUID()}.webp`])).rejects.toThrow(/row-level security/);
    await expect(bia.run(put, [`${bia.id}/qualquer.exe`])).rejects.toThrow(/row-level security/);
    await expect(t.session().run(put, [mine])).rejects.toThrow(/row-level security/);
    expect(await t.session().rows(`select * from storage.objects`)).toHaveLength(0);
    expect((await rafa.run(`delete from storage.objects where name = $1`, [mine])).affectedRows).toBe(0);
    expect((await bia.run(`delete from storage.objects where name = $1`, [mine])).affectedRows).toBe(1);
  });

  test('no máximo 100 arquivos por pasta', async () => {
    const bia = await t.guest();
    for (let i = 0; i < 100; i++) await bia.run(put, [`${bia.id}/${randomUUID()}.jpg`]);
    await expect(bia.run(put, [`${bia.id}/${randomUUID()}.jpg`])).rejects.toThrow(/row-level security/);
  });
});
