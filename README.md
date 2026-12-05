# Convite interativo de aniversário

Site de convite com confirmação de presença, galeria de fotos com reações e painel da aniversariante.
React + TypeScript, Supabase e Vercel.

O repositório é público: local, horário, regras, chaves e e-mails ficam só no banco e em arquivos ignorados pelo git.

## No computador

```sh
npm install
npm run dev      # abre em http://localhost:5173
npm test         # usa o Microsoft Edge instalado (ou defina BROWSER=chrome)
npm run build
```

## 1. Criar o projeto no Supabase

1. **New project**. Em **Region**, escolha uma região específica perto dos convidados, como South America (São Paulo). Ela não pode ser mudada depois.
2. Guarde a senha do banco com você. O site não precisa dela.

## 2. Montar o banco (SQL Editor)

1. Cole e rode `supabase/schema.sql` inteiro. Depois, em uma consulta nova, rode `supabase/002-comentarios.sql`.
2. Copie `supabase/seed.example.sql` para `supabase/seed.private.sql` (ignorado pelo git) e troque pelos textos reais.
3. No fim do arquivo privado, defina a primeira chave do link do convite, com pelo menos 20 caracteres aleatórios:

   ```sql
   update settings set invite_key_hash = hash_secret('TROQUE-POR-UMA-CHAVE-LONGA-E-ALEATORIA') where id = 1;
   ```

4. Rode o arquivo privado. O link do convite é `https://SEU-SITE/#k=SUA-CHAVE`.

## 3. Liberar a entrada sem senha

**Authentication → Sign In / Providers → Allow anonymous sign-ins** → salvar.

O Supabase limita as sessões anônimas por rede (30 por hora, por padrão). Se muita gente for entrar pelo mesmo Wi-Fi, aumente em **Authentication → Rate Limits**.

## 4. Variáveis de ambiente

Crie `.env.local` a partir de `.env.example`:

```
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxx
```

A URL aparece no botão **Connect**; a chave, em **Settings → API Keys**.
Use somente a chave **publishable** (ou a antiga `anon`). A chave secreta (`sb_secret_...` / `service_role`) nunca entra no site.

## 5. Criar a conta da administradora

1. **Authentication → Users → Add user → Create new user**, com seu e-mail, uma senha forte e a confirmação automática marcada.
2. No SQL Editor, troque o nome e o e-mail abaixo e rode **uma vez**:

   ```sql
   with perfil as (
     insert into guests (name, avatar) values ('SEU NOME', 0) returning id
   )
   insert into admins (auth_uid, guest_id)
   select u.id, perfil.id from auth.users u cross join perfil
    where u.email = 'SEU-EMAIL@exemplo.com';
   ```

3. Abra `/admin`, entre com e-mail e senha e cadastre o aplicativo autenticador (QR code). Nos próximos acessos será pedido o código de 6 dígitos.

Entrar no painel troca a sessão daquele navegador pela sua conta.

## 6. Publicar na Vercel

1. **Add New → Project** e importe este repositório (ramo de produção: `main`).
2. Em **Environment Variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. **Deploy**. Depois, o link do convite é o endereço publicado seguido de `/#k=SUA-CHAVE`.

Para trocar o link: painel → **Gerar novo link do convite**. O anterior deixa de valer para quem ainda não entrou.

## Atualizações do banco

Arquivos `supabase/0NN-*.sql` trazem mudanças no banco. Em um projeto que já está no ar, rode cada arquivo novo **uma vez**, no SQL Editor, **antes** de publicar a versão do site que depende dele. Nunca rode o `schema.sql` de novo.

- `002-comentarios.sql`: comentários nas fotos.

## Se o site mostrar "Não consegui falar com a festa"

Projetos gratuitos do Supabase pausam depois de uma semana sem uso. No painel do Supabase, abra o projeto e clique em **Restore**. Os dados continuam lá.

Se alguém perder o acesso: painel → convidado → **Novo link de volta**.

## Cópia das fotos

Painel → **Fotos → Baixar fotos (ZIP)**. Vem junto o arquivo `lista.csv` com autor, legenda e categoria.

## Créditos

Emojis: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji), licença MIT (`public/emoji/LICENSE.txt`).
