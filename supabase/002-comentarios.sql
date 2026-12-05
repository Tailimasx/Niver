-- Comentários nas fotos. Rode UMA vez no editor SQL, depois do schema.sql.

create table comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references photos on delete cascade,
  guest_id uuid not null references guests on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index comments_photo on comments (photo_id, created_at);
create index comments_guest on comments (guest_id);

create function add_comment(p_photo uuid, p_body text) returns comments
  language plpgsql security definer set search_path = public as $$
declare
  v_guest uuid := require_guest();
  v_body text := btrim(coalesce(p_body, ''));
  v_row comments;
begin
  if char_length(v_body) not between 1 and 200 then
    raise exception 'O comentário precisa ter de 1 a 200 caracteres.';
  end if;
  if not exists (select 1 from photos where id = p_photo) then
    raise exception 'Essa foto não existe mais.';
  end if;
  perform pg_advisory_xact_lock(hashtext('comentario' || v_guest::text));
  if (select count(*) from comments where guest_id = v_guest) >= 300 then
    raise exception 'Você já chegou ao limite de comentários.';
  end if;
  insert into comments (photo_id, guest_id, body) values (p_photo, v_guest, v_body) returning * into v_row;
  return v_row;
end $$;

revoke all on comments from anon, authenticated;
revoke execute on function add_comment(uuid, text) from public, anon, authenticated;
grant select, delete on comments to authenticated;
grant execute on function add_comment(uuid, text) to authenticated;

alter table comments enable row level security;
create policy ler on comments for select to authenticated using (current_guest_id() is not null);
create policy apaga on comments for delete to authenticated using (guest_id = current_guest_id() or is_admin());
