import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createDb } from './setup';

let t: Awaited<ReturnType<typeof createDb>>;
beforeEach(async () => { t = await createDb(); });
afterEach(() => t.db.close());

const add = `select id from add_comment($1, $2)`;

async function withPhoto() {
  const bia = await t.guest('Bia');
  const id = randomUUID();
  await bia.run(`select * from create_photo($1, 'webp', '', 'antes', 800, 600)`, [id]);
  return { bia, photo: id };
}

describe('comentários', () => {
  test('convidado comenta e todos os convidados leem', async () => {
    const { bia, photo } = await withPhoto();
    const leo = await t.guest('Leo');
    await leo.run(add, [photo, '  essa vai pro mural  ']);
    const rows = await bia.rows(`select photo_id, guest_id, body from comments`);
    expect(rows).toEqual([{ photo_id: photo, guest_id: leo.id, body: 'essa vai pro mural' }]);
  });

  test('sem cadastro ou bloqueado não lê nem comenta', async () => {
    const { bia, photo } = await withPhoto();
    await bia.run(add, [photo, 'oi']);
    const stranger = t.session();
    expect(await stranger.rows(`select * from comments`)).toHaveLength(0);
    await expect(stranger.run(add, [photo, 'oi'])).rejects.toThrow(/convite/);
    await expect(t.session(null).run(`select * from comments`)).rejects.toThrow(/permission/i);
    const adm = await t.admin();
    await adm.run(`update guests set blocked = true where id = $1`, [bia.id]);
    await expect(bia.run(add, [photo, 'oi'])).rejects.toThrow();
  });

  test.each([['vazio', '   '], ['com 201 caracteres', 'a'.repeat(201)]])('recusa comentário %s', async (_, body) => {
    const { bia, photo } = await withPhoto();
    await expect(bia.run(add, [photo, body])).rejects.toThrow(/comentário/i);
  });

  test('aceita 200 caracteres', async () => {
    const { bia, photo } = await withPhoto();
    await bia.run(add, [photo, 'a'.repeat(200)]);
    expect(await bia.rows(`select * from comments`)).toHaveLength(1);
  });

  test('foto inexistente é recusada', async () => {
    const { bia } = await withPhoto();
    await expect(bia.run(add, [randomUUID(), 'oi'])).rejects.toThrow(/foto/i);
  });

  test('ninguém escreve direto na tabela nem em nome de outra pessoa', async () => {
    const { bia, photo } = await withPhoto();
    const leo = await t.guest('Leo');
    await expect(bia.run(`insert into comments (photo_id, guest_id, body) values ($1, $2, 'x')`, [photo, leo.id])).rejects.toThrow(/permission/i);
    const id = await leo.value<string>(add, [photo, 'original']);
    await expect(bia.run(`update comments set body = 'mudei' where id = $1`, [id])).rejects.toThrow(/permission/i);
  });

  test('cada um apaga o próprio; a administradora apaga qualquer um', async () => {
    const { bia, photo } = await withPhoto();
    const leo = await t.guest('Leo');
    const mine = await bia.value<string>(add, [photo, 'da Bia']);
    const theirs = await leo.value<string>(add, [photo, 'do Leo']);
    await bia.run(`delete from comments where id = $1`, [theirs]);
    expect(await bia.rows(`select id from comments order by body`)).toEqual([{ id: mine }, { id: theirs }]);
    await bia.run(`delete from comments where id = $1`, [mine]);
    const adm = await t.admin();
    await adm.run(`delete from comments where id = $1`, [theirs]);
    expect(await adm.rows(`select * from comments`)).toHaveLength(0);
  });

  test('apagar a foto apaga os comentários dela', async () => {
    const { bia, photo } = await withPhoto();
    await bia.run(add, [photo, 'oi']);
    await bia.run(`delete from photos where id = $1`, [photo]);
    expect(await t.admin().then((a) => a.rows(`select * from comments`))).toHaveLength(0);
  });

  test('o 301º comentário da mesma pessoa é recusado', async () => {
    const { bia, photo } = await withPhoto();
    await t.db.query(`insert into comments (photo_id, guest_id, body) select $1, $2, 'oi' from generate_series(1, 300)`, [photo, bia.id]);
    await expect(bia.run(add, [photo, 'mais um'])).rejects.toThrow(/limite/);
  });
});
