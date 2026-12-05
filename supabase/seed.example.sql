-- Modelo com dados fictícios. Copie para supabase/seed.private.sql (ignorado pelo git),
-- troque pelos textos reais e rode no editor SQL do Supabase depois do schema.sql.
insert into settings (id, event) values (1, $json$
{
  "infoLines": ["Dia DD/MM vamos em Nome do Local (Bairro, Rua) às 20h.", "Observação divertida aqui."],
  "allowed": ["Se divertir"],
  "forbidden": ["Não se divertir"]
}
$json$::jsonb)
on conflict (id) do update set event = excluded.event;
