-- Banco do convite. Rode inteiro no editor SQL de um projeto Supabase novo.
-- Regra geral: o navegador lê o que a RLS permite e escreve por meio das funções abaixo.

create table settings (
  id int primary key check (id = 1),
  invite_key_hash text not null default '',
  event jsonb not null default '{}'
);

create table guests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  avatar smallint not null check (avatar between 0 and 12),
  blocked boolean not null default false,
  created_at timestamptz not null default now()
);

create table guest_private (
  guest_id uuid primary key references guests on delete cascade,
  email text not null check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  return_token_hash text not null unique
);

create table guest_sessions (
  auth_uid uuid primary key,
  guest_id uuid not null references guests on delete cascade
);

create table admins (
  auth_uid uuid primary key,
  guest_id uuid not null references guests on delete cascade
);

create table rsvps (
  guest_id uuid primary key references guests on delete cascade,
  choice text not null check (choice in ('sim', 'talvez', 'nao')),
  updated_at timestamptz not null default now()
);

create table photos (
  id uuid primary key,
  guest_id uuid not null references guests on delete cascade,
  path text not null,
  thumb_path text not null,
  caption text check (char_length(caption) <= 250),
  category text not null check (category in ('antes', 'evento')),
  width int not null check (width between 1 and 10000),
  height int not null check (height between 1 and 10000),
  created_at timestamptz not null default now()
);
create index photos_guest on photos (guest_id);

create table reactions (
  photo_id uuid not null references photos on delete cascade,
  guest_id uuid not null references guests on delete cascade,
  emoji text not null check (emoji in ('😂', '❤️', '🔥', '🥰', '😢', '🤣')),
  primary key (photo_id, guest_id, emoji)
);

-- Funções ---------------------------------------------------------------

create function app_now() returns timestamptz language sql stable as 'select now()';

create function hash_secret(p text) returns text language sql immutable
  as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

create function new_secret() returns text language sql volatile
  as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create function is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
     and exists (select 1 from admins where auth_uid = auth.uid())
$$;

create function current_guest_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select case
    when is_admin() then (select guest_id from admins where auth_uid = auth.uid())
    else (select g.id from guest_sessions s join guests g on g.id = s.guest_id
           where s.auth_uid = auth.uid() and not g.blocked)
  end
$$;

create function require_guest() returns uuid
  language plpgsql stable security definer set search_path = public as $$
declare v uuid := current_guest_id();
begin
  if v is null then raise exception 'Abra o link do convite para entrar.'; end if;
  return v;
end $$;

create function require_admin() returns void
  language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Acesso restrito.'; end if;
end $$;

create function check_invite_key(p_key text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from settings where invite_key_hash = hash_secret(p_key))
$$;

create function register_guest(p_key text, p_name text, p_email text, p_avatar int) returns text
  language plpgsql security definer set search_path = public as $$
declare
  v_guest uuid;
  v_token text := new_secret();
begin
  if auth.uid() is null or not check_invite_key(p_key) then
    raise exception 'Link do convite inválido.';
  end if;
  if p_avatar is null or p_avatar not between 1 and 12 then
    raise exception 'Escolha um avatar.';
  end if;
  -- toque duplo: uma sessão cadastra um convidado só
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select guest_id into v_guest from guest_sessions where auth_uid = auth.uid();
  if v_guest is not null then
    if exists (select 1 from guests where id = v_guest and blocked) then
      raise exception 'Este acesso foi bloqueado.';
    end if;
    update guest_private set return_token_hash = hash_secret(v_token) where guest_id = v_guest;
    return v_token;
  end if;
  insert into guests (name, avatar) values (btrim(p_name), p_avatar) returning id into v_guest;
  insert into guest_private values (v_guest, btrim(p_email), hash_secret(v_token));
  insert into guest_sessions values (auth.uid(), v_guest);
  return v_token;
end $$;

create function claim_return_token(p_token text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_guest uuid;
begin
  select g.id into v_guest from guest_private p join guests g on g.id = p.guest_id
   where p.return_token_hash = hash_secret(p_token) and not g.blocked;
  if auth.uid() is null or v_guest is null then
    raise exception 'Link de volta inválido.';
  end if;
  insert into guest_sessions values (auth.uid(), v_guest)
    on conflict (auth_uid) do update set guest_id = excluded.guest_id;
  return v_guest;
end $$;

create function get_event() returns jsonb
  language plpgsql stable security definer set search_path = public as $$
begin
  perform require_guest();
  return (select event from settings where id = 1);
end $$;

create function set_rsvp(p_choice text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  insert into rsvps (guest_id, choice) values (require_guest(), p_choice)
    on conflict (guest_id) do update set choice = excluded.choice, updated_at = now();
end $$;

create function create_photo(p_id uuid, p_ext text, p_caption text, p_category text, p_width int, p_height int)
  returns photos language plpgsql security definer set search_path = public as $$
declare
  v_guest uuid := require_guest();
  v_row photos;
  v_category text;
begin
  if p_ext is null or p_ext not in ('webp', 'jpg') then raise exception 'Formato de imagem inválido.'; end if;
  perform pg_advisory_xact_lock(hashtext(v_guest::text));
  select * into v_row from photos where id = p_id and guest_id = v_guest;
  if found then return v_row; end if;
  if (select count(*) from photos where guest_id = v_guest) >= 50 then
    raise exception 'Você já chegou ao limite de 50 fotos.';
  end if;
  v_category := case
    when app_now() < timestamptz '2026-12-12 00:00:00-03' then 'antes'
    else coalesce(p_category, 'evento')
  end;
  insert into photos (id, guest_id, path, thumb_path, caption, category, width, height)
  values (p_id, v_guest,
          v_guest || '/' || p_id || '.' || p_ext,
          v_guest || '/' || p_id || '_thumb.' || p_ext,
          nullif(btrim(p_caption), ''), v_category, p_width, p_height)
  returning * into v_row;
  return v_row;
end $$;

create function set_reaction(p_photo uuid, p_emoji text, p_on boolean) returns void
  language plpgsql security definer set search_path = public as $$
declare v_guest uuid := require_guest();
begin
  if p_on then
    insert into reactions values (p_photo, v_guest, p_emoji) on conflict do nothing;
  else
    delete from reactions where photo_id = p_photo and guest_id = v_guest and emoji = p_emoji;
  end if;
end $$;

create function admin_set_invite_key(p_key text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  perform require_admin();
  if char_length(p_key) < 20 then raise exception 'Chave curta demais.'; end if;
  update settings set invite_key_hash = hash_secret(p_key) where id = 1;
end $$;

create function admin_new_return_token(p_guest uuid) returns text
  language plpgsql security definer set search_path = public as $$
declare v_token text := new_secret();
begin
  perform require_admin();
  update guest_private set return_token_hash = hash_secret(v_token) where guest_id = p_guest;
  if not found then raise exception 'Convidado não encontrado.'; end if;
  return v_token;
end $$;

-- Quantidade de arquivos na pasta do convidado (fora da RLS, para não haver recursão).
create function own_folder_count() returns bigint
  language sql stable security definer set search_path = public as $$
  select count(*) from storage.objects
   where bucket_id = 'photos' and name like current_guest_id()::text || '/%'
$$;

-- Permissões --------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on guests, guest_private, admins, rsvps, photos, reactions to authenticated;
grant update, delete on guests, photos to authenticated;

grant execute on function check_invite_key(text) to anon, authenticated;
grant execute on function
  is_admin(), current_guest_id(), own_folder_count(),
  register_guest(text, text, text, int), claim_return_token(text), get_event(), set_rsvp(text),
  create_photo(uuid, text, text, text, int, int), set_reaction(uuid, text, boolean),
  admin_set_invite_key(text), admin_new_return_token(uuid)
to authenticated;

alter table settings enable row level security;
alter table guests enable row level security;
alter table guest_private enable row level security;
alter table guest_sessions enable row level security;
alter table admins enable row level security;
alter table rsvps enable row level security;
alter table photos enable row level security;
alter table reactions enable row level security;

create policy ler on guests for select to authenticated using (current_guest_id() is not null);
create policy admin_altera on guests for update to authenticated using (is_admin()) with check (is_admin());
create policy admin_apaga on guests for delete to authenticated using (is_admin());
create policy admin_le on guest_private for select to authenticated using (is_admin());
create policy ler_a_propria on admins for select to authenticated using (auth_uid = auth.uid());
create policy ler on rsvps for select to authenticated using (guest_id = current_guest_id() or is_admin());
create policy ler on photos for select to authenticated using (current_guest_id() is not null);
create policy admin_altera on photos for update to authenticated using (is_admin()) with check (is_admin());
create policy apaga on photos for delete to authenticated using (guest_id = current_guest_id() or is_admin());
create policy ler on reactions for select to authenticated using (current_guest_id() is not null);

-- Arquivos ----------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'photos' and current_guest_id() is not null);

create policy fotos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}(_thumb)?\.(webp|jpg)$'
    and (storage.foldername(name))[1] = current_guest_id()::text
    and own_folder_count() < 100
  );

create policy fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = current_guest_id()::text or is_admin()));
