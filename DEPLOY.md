# Colocando o Influ no ar (Vercel + Neon)

> **Produção hoje (dezembro/2026):** o banco saiu do Neon e mora no schema `influ` de um projeto **Supabase**
> próprio (região sa-east-1, São Paulo), com um usuário próprio, `influ_app`, cujo `search_path` é `influ`. As chaves
> públicas do Supabase (anon/authenticated) não têm acesso ao schema.
> As funções da Vercel rodam em `gru1` (São Paulo, perto do banco).
>
> - `DATABASE_URL`: pooler em modo transação, `postgresql://influ_app.<ref>:<senha>@aws-1-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=no-verify`
> - `DATABASE_URL_UNPOOLED` (migrações): o mesmo endereço na porta `5432` (modo sessão)
> - A tabela de controle das migrações é `influ.__drizzle_migrations` (veja `drizzle.config.ts`).
> - **Atenção ao gerar migrações novas** (`npm run db:generate`): o drizzle-kit escreve `"public"."tabela"` nas chaves
>   estrangeiras. Troque `"public".` por nada antes de subir, senão a migração procura a tabela no schema errado.
>
> O passo a passo abaixo (Neon) continua valendo para quem quiser subir uma cópia própria do zero.

No fim deste guia você terá um link como `https://influ-seunome.vercel.app`, com HTTPS e banco de dados na nuvem, para abrir no celular na frente do investidor. Custo: **R$ 0** nos planos grátis.

Tempo estimado: 40 minutos na primeira vez.

```
 Seu PC ──(GitHub Desktop)──► GitHub ──(deploy automático)──► Vercel (site + API, São Paulo)
                                                                  │
                                                                  ├──► Neon (PostgreSQL, São Paulo)
                                                                  ├──► Groq (IA)
                                                                  └──► Cloudflare R2 (fotos, opcional)
```

**O que cada peça faz (vale saber explicar para o investidor):**

| Peça | Papel | Por que ela |
|---|---|---|
| **GitHub** | Guarda o código e o histórico de versões | É a fonte da verdade. Cada mudança enviada vira um deploy novo. |
| **Vercel** | Roda o Next.js: as páginas e as server actions | Foi criada pela mesma empresa do Next.js. Tem HTTPS, região São Paulo (`gru1`) e deploy a cada `push`. |
| **Neon** | Banco PostgreSQL "serverless" | Tem plano grátis, região São Paulo e "dorme" quando ninguém usa. É o mesmo Postgres do Docker, então nada no código muda. |
| **Groq** | A IA (busca em português, briefing, contrato) | Você já tem a chave. Sem ela, o app usa regras simples. |
| **Cloudflare R2** | Guarda as fotos enviadas | Opcional. Sem ele, as fotos ficam no próprio banco, o que funciona, mas enche o plano grátis do Neon mais rápido. |

---

## 0. O que já foi preparado no código

Você não precisa mexer em nada disto, mas é bom saber o que existe:

- **Migrações versionadas** (`drizzle/*.sql`). A cada deploy, a Vercel roda `drizzle-kit migrate` antes do build (script `vercel-build`). O banco é atualizado sozinho e nada é apagado.
- **`/api/health`** responde se o site e o banco estão vivos. Serve para monitorar.
- **`/api/cron/liberacoes`**: uma vez por dia, a Vercel chama essa rota, que libera os pagamentos de entregas que a marca não aprovou em 3 dias. Ela é protegida por `CRON_SECRET`.
- **`/api/admin/seed?token=...`** carrega a demonstração pelo navegador. Se o banco já tiver dados, ela não faz nada.
- **Segurança:**
  - o app se recusa a subir em produção sem um `AUTH_SECRET` forte;
  - o cookie de login fica "Secure" automaticamente em HTTPS;
  - depois de 5 senhas erradas, o login bloqueia por 15 minutos;
  - os cabeçalhos de segurança (HSTS, anti-iframe etc.) já estão ligados;
  - o seed se recusa a apagar um banco de produção.
- **`DEMO_MODE=1`** mostra a faixa "Ambiente de demonstração" e pede ao Google para não indexar o site.

---

## 1. Criar as contas (todas grátis)

1. **GitHub**: https://github.com/signup
2. **GitHub Desktop**: https://desktop.github.com. É um programa para enviar o código sem usar terminal.
3. **Vercel**: https://vercel.com/signup. Clique em **Continue with GitHub**, porque isso já liga as duas contas.
4. **Neon**: https://console.neon.tech/signup. Também dá para entrar com o GitHub.
5. (opcional) **Cloudflare**: https://dash.cloudflare.com/sign-up, para o R2.

---

## 2. Enviar o código para o GitHub

1. Abra o **GitHub Desktop** → *File → Add local repository* → escolha a pasta `influ`.
2. Ele vai dizer que a pasta não é um repositório. Clique em **create a repository**, depois em **Create repository**.
3. Confira a lista de arquivos à esquerda. **O `.env` NÃO pode aparecer.** Ele está no `.gitignore` porque tem suas chaves. Se aparecer, pare e me avise.
4. Escreva um resumo como "Primeira versão do Influ" e clique em **Commit to main**.
5. Clique em **Publish repository**. **Deixe marcado "Keep this code private".**

> 💡 **Conceito:** *commit* é uma "foto" do código naquele momento. *Push/Publish* envia essas fotos para o GitHub. Daqui em diante, cada mudança vira um commit e um *Push origin*, e a Vercel publica sozinha em cerca de 1 minuto.

---

## 3. Criar o banco no Neon

1. No painel do Neon, clique em **New Project**.
   - Name: `influ`
   - Postgres version: a padrão (16 ou mais nova)
   - **Region: AWS South America East 1 (São Paulo)**. Isso é importante: com o site e o banco na mesma cidade, cada página carrega mais rápido.
2. Depois de criar, clique em **Connect** (ou *Connection string*).
3. Copie **duas** strings e guarde num bloco de notas:
   - com **Connection pooling ligado** (o host tem `-pooler`): esta será a `DATABASE_URL`;
   - com **Connection pooling desligado**: esta será a `DATABASE_URL_UNPOOLED`, usada só nas migrações.

   As duas terminam com `?sslmode=require`. Mantenha isso.

> 💡 **Por que duas?** Na Vercel cada acesso abre uma "mini função" que pode precisar do banco. O *pooler* do Neon divide poucas conexões reais entre muitas funções, para que o banco não seja afogado. Já as migrações (que criam tabelas) preferem uma conexão direta e exclusiva.

---

## 4. Gerar os segredos

Você precisa de três textos aleatórios. A forma mais fácil é abrir https://generate-secret.vercel.app/48 e recarregar a página três vezes, copiando cada resultado:

| Variável | Para que serve |
|---|---|
| `AUTH_SECRET` | Assina o cookie de login. Se vazar, alguém poderia se passar por outro usuário. |
| `CRON_SECRET` | Só a Vercel pode chamar a liberação automática de pagamentos. |
| `SEED_TOKEN` | Só você pode carregar ou recarregar a demonstração. |

---

## 5. Publicar na Vercel

1. Na Vercel, clique em **Add New… → Project** → escolha o repositório `influ` → **Import**.
2. Framework: **Next.js** (é detectado sozinho). Não mude Build Command nem Output: o `vercel.json` já cuida disso.
3. Abra **Environment Variables** e cadastre:

| Nome | Valor |
|---|---|
| `DATABASE_URL` | string do Neon **com** `-pooler` |
| `DATABASE_URL_UNPOOLED` | string do Neon **sem** pooler |
| `AUTH_SECRET` | segredo 1 |
| `CRON_SECRET` | segredo 2 |
| `SEED_TOKEN` | segredo 3 |
| `GROQ_API_KEY` | sua chave `gsk_...` |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` |
| `GROQ_FAST_MODEL` | `llama-3.1-8b-instant` |
| `PLATFORM_FEE_PERCENT` | `10` |
| `DEMO_MODE` | `1` |

   Não cadastre `COOKIE_SECURE`. O app detecta o HTTPS sozinho.

4. Clique em **Deploy**. No log do build, procure `migrations applied successfully!`: é o banco do Neon recebendo as tabelas.
5. Quando terminar, a Vercel mostra o link do site.

---

## 6. Carregar a demonstração

Abra no navegador, trocando pelos seus dados:

```
https://SEU-SITE.vercel.app/api/admin/seed?token=SEU_SEED_TOKEN
```

A resposta deve ser `✔ 153 influenciadores, 63 marcas, 3 agências...`. Pronto: entre com `marca@influ.app` e a senha que você pôs em `SEED_PASSWORD` (sem essa variável, a senha é `influ123`; não use isso num site público). Com `DEMO_MODE=1`, a tela de login mostra botões para entrar na demonstração sem senha.

> Já tinha carregado a demo antes desta versão? Use `&reset=1` uma vez para trocar pela demo nova (com agências e 6 meses de histórico).

- Se abrir de novo, a resposta é `seed ignorado`, porque o banco já tem dados (isso é proteção, não erro).
- Para **colocar as imagens ilustrativas** nos perfis da demo sem apagar nada, use `&ilustrar=1` no lugar de `&reset=1`.
- Para **zerar a demo** depois de uma apresentação, acrescente `&reset=1` no fim do link. Isso só funciona com `DEMO_MODE=1`, para nunca apagar dados reais.

---

## 7. Conferir se está tudo certo

- [ ] `https://SEU-SITE/api/health` mostra `{"ok":true,"banco":"ok"}`.
- [ ] O login funciona, a vitrine aparece com fotos e o chat envia mensagens.
- [ ] Em Vercel → *Settings → Cron Jobs* aparece `/api/cron/liberacoes`, uma vez por dia.
- [ ] A busca em português ("influenciadora fitness em Joinville até 500") funciona, o que confirma que a IA está ligada.
- [ ] O site abre no celular e pode ser adicionado à tela inicial (PWA).

---

## 8. (Opcional) Fotos no Cloudflare R2

Faça isto quando pessoas reais começarem a enviar fotos. A demonstração funciona sem R2.

1. Cloudflare → **R2 Object Storage** → ative o plano grátis (ele pede um cartão, mas não cobra dentro do limite grátis).
2. **Create bucket** → nome `influ-uploads`.
3. Dentro do bucket: **Settings → Public access → R2.dev subdomain → Allow**. Copie a URL `https://pub-xxxx.r2.dev`.
4. Volte para R2 → **Manage API tokens → Create API token** → permissão **Object Read & Write**, só para esse bucket. Copie o *Access Key ID* e o *Secret Access Key*. Eles aparecem uma vez só.
5. Na Vercel, cadastre `R2_ACCOUNT_ID` (aparece na página do R2), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=influ-uploads` e `R2_PUBLIC_URL=https://pub-xxxx.r2.dev`.
6. Vercel → *Deployments* → **Redeploy**. As novas fotos vão para o R2; as antigas continuam no banco e seguem funcionando.

---

## 8.1 (Opcional) E-mails de verdade com o Resend

Sem configurar nada, os e-mails funcionam em **modo simulado**: aparecem só em **Admin → ✉️ E-mails enviados**, com a prévia exata. Para eles chegarem de verdade:

1. Crie uma conta em https://resend.com (grátis: 100 e-mails por dia, 3.000 por mês).
2. **API Keys → Create API Key** (permissão *Sending access*). Copie a chave `re_...` — ela aparece uma vez só.
3. Na Vercel, cadastre (marcando **Production, Preview e Development**):

| Nome | Valor |
|---|---|
| `RESEND_API_KEY` | `re_...` |
| `EMAIL_FROM` | `Influ <onboarding@resend.dev>` |
| `EMAIL_REDIRECT_TO` | **o mesmo e-mail da sua conta Resend** |

4. **Redeploy**. Faça uma parceria na demo: os e-mails chegam na sua caixa com `[para fulano@...]` no assunto.

> ⚠️ **Por que o `EMAIL_REDIRECT_TO`?** Sem domínio próprio, o Resend só entrega e-mails para o endereço da sua própria conta (o remetente `onboarding@resend.dev` é só para testes). O redirecionamento manda tudo para você — perfeito para demonstrar ao investidor no celular.
>
> **Quando tiver domínio** (ex.: `influ.com.br`): Resend → **Domains → Add Domain**, copie os registros DNS para onde você registrou o domínio, espere ficar *Verified*, troque `EMAIL_FROM` para `Influ <avisos@influ.com.br>` e **apague** o `EMAIL_REDIRECT_TO`. Aí cada pessoa recebe o próprio e-mail.

Contas de demonstração (`@influ.app`) nunca recebem e-mail de verdade — a não ser com o redirecionamento ligado.

---

## 8.2 (Opcional) Avisos por WhatsApp

Sem configurar nada, as mensagens de WhatsApp ficam em **modo simulado**: aparecem só em *Admin → Mensagens enviadas*. Elas só são geradas para quem informou o celular e marcou o aceite em *Meu painel*. Para enviar de verdade, pela API oficial da Meta:

1. Crie um app em https://developers.facebook.com, escolha o tipo **Business** e adicione o produto **WhatsApp**.
2. Em **WhatsApp → Configuração da API**, copie o **ID do número de telefone** e gere um **token de acesso**. Para produção, use um token permanente de um *usuário do sistema* do Gerenciador de Negócios.
3. Em **WhatsApp Manager → Modelos de mensagem**, crie o modelo `influ_aviso` (categoria *Utilidade*, idioma *Português (BR)*) com o texto `Influ: {{1}}` e espere a aprovação.
4. Na Vercel, cadastre `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` e, se o modelo tiver outro nome, `WHATSAPP_TEMPLATE`. Depois faça o **Redeploy**.

> As regras do WhatsApp exigem que o usuário **aceite** receber mensagens, e que mensagens iniciadas pela empresa usem um **modelo aprovado**. Por isso existe o aceite no perfil. Confira os preços por conversa na página da Meta antes de ligar.

---

## 8.3 Dados da empresa nos Termos

Os Termos de Uso (`/termos`) e a Política de Privacidade (`/privacidade`) já estão no ar, com foro em Santos/SP e o seu Gmail como contato de privacidade.
A empresa responsável já está no código (`src/lib/legal.ts`): Rico de Seguidores Agências de Publicidade Ltda, CNPJ 66.720.677/0001-02, Rua Pais Leme, 215, Pinheiros, São Paulo/SP.
Se um dia mudar (outra empresa, outro endereço), dá para trocar sem mexer no código:

Vercel → seu projeto → **Settings → Environment Variables** e crie (marcando Production e Preview):

| Variável | Exemplo |
|---|---|
| `LEGAL_COMPANY_NAME` | Influ Tecnologia Ltda. |
| `LEGAL_CNPJ` | 00.000.000/0001-00 |
| `LEGAL_ADDRESS` | Rua X, 100, Santos/SP |
| `LEGAL_CONTACT_EMAIL` | (opcional) privacidade@seudominio.com.br |

Depois, **Redeploy**. Não precisa mexer no código.

> ⚠️ Os textos são um modelo bem feito para o MVP, mas **não substituem um advogado**. Antes de movimentar dinheiro de verdade, peça uma revisão.
> Se mudar algo relevante no texto, troque `TERMS_VERSION` em `src/lib/legal.ts`: todo mundo aceita de novo no próximo acesso.

## 8.4 (Opcional) Alerta de erros com o Sentry

Sem configurar nada, todo erro já fica registrado em **Admin → 🛠️ Erros** (guardado 90 dias).
Para receber **e-mail na hora** que algo quebrar:

1. Crie conta grátis em **sentry.io** (plano Developer, 5 mil erros/mês).
2. **Create Project** → plataforma **Next.js** → nome `influ`. Pule as instruções de instalação (o Influ já envia sozinho).
3. Copie o **DSN** (algo como `https://abc123@o456.ingest.us.sentry.io/789`). Fica em Settings → Projects → influ → Client Keys.
4. Vercel → Environment Variables → `SENTRY_DSN` = o DSN → Redeploy.
5. Em Admin → Erros, o card "Sentry" passa para **Ligado**.

## 8.5 Testes automáticos no GitHub (já ligados)

A cada `git push`, o GitHub roda **todos os testes** sozinho (arquivo `.github/workflows/ci.yml`): sobe um banco de teste,
gera a demo, liga o app e testa cadastro, contrato, pagamento, agência, permuta, cupom, LGPD etc. Leva uns 15 minutos.

- Veja em **GitHub → seu repositório → Actions**. ✅ verde = tudo certo; ❌ vermelho = algo quebrou (o GitHub também manda e-mail).
- Clicando numa execução com ❌, em **Artifacts** você baixa os prints e o log de cada teste.
- Não usa o banco de produção nem nenhum segredo seu.
- Rodar no seu PC (com o app ligado em localhost:3000 e Python + Playwright instalados): `npm run test:e2e`.

## 8.6 Backup do banco

1. **Neon (já vem ligado):** dá para voltar o banco para um momento recente (no plano grátis o histórico é curto, de algumas horas; confira em Settings → Storage)
   (Neon → seu projeto → **Restore**). É o que salva um "apaguei sem querer".
2. **Backup semanal no GitHub (liga em 2 minutos):** toda segunda às 6h, o GitHub faz uma cópia do banco e guarda 30 dias.
   - Neon → **Connect** → desmarque *Connection pooling* → copie a connection string (sem `-pooler`).
   - GitHub → repositório → **Settings → Secrets and variables → Actions → New repository secret**:
     - `BACKUP_DATABASE_URL` = a connection string copiada
     - `BACKUP_PASSWORD` = uma senha forte (obrigatória: o repositório é público, então o arquivo sempre sai criptografado; guarde essa senha num lugar seguro)
   - Para testar agora: **Actions → Backup do banco → Run workflow**.
   - Para restaurar: baixe o arquivo em Artifacts, `gpg -d influ-AAAA-MM-DD.dump.gpg > influ.dump`
     e `pg_restore --clean --no-owner -d "CONNECTION_STRING" influ.dump`.

## 8.7 Pagamentos reais com o Asaas (começando pelo sandbox)

Com a chave do Asaas configurada, a carteira deixa de ser simulada:
- a marca paga o depósito da parceria (ou recarrega o saldo) com **Pix, boleto ou cartão**;
- quando o pagamento cai, o depósito retido é feito **sozinho** e o influenciador é avisado;
- o influenciador (e a agência) **saca por Pix** para a chave cadastrada na carteira.

**1. Variáveis no Vercel** (Settings → Environment Variables, marque Production e Preview):

| Variável | Valor |
|---|---|
| `ASAAS_API_KEY` | a chave do **sandbox** (começa com `$aact_hmlg_`) |
| `ASAAS_ENV` | `sandbox` |
| `ASAAS_WEBHOOK_TOKEN` | invente uma senha longa (ex.: gere em 1password ou `openssl rand -hex 24`) |
| `ASAAS_WALLET_ID` | o Wallet ID da conta (fica guardado para o split no futuro) |

Depois, **Redeploy**. A carteira passa a mostrar "processados pelo Asaas (ambiente de testes)".

**2. Avisos automáticos (webhook)** — sandbox.asaas.com → menu do usuário → **Integrações → Webhooks → Adicionar**:
- URL: `https://SEU-SITE/api/webhooks/asaas`
- E-mail: o seu · Versão da API: v3 · **Token de autenticação**: o mesmo `ASAAS_WEBHOOK_TOKEN`
- Tipo de envio: **sequencial** · Eventos: marque **todos de Cobranças** e **todos de Transferências**
- Ative e salve.

> Sem o webhook também funciona: a tela de pagamento confere no Asaas sozinha a cada poucos segundos. O webhook só deixa tudo instantâneo, mesmo com a tela fechada.

**3. Validação de saque (recomendado, obrigatório em produção na prática)** — **Integrações → Mecanismos de segurança**:
- URL: `https://SEU-SITE/api/webhooks/asaas/saque` · Token: o mesmo `ASAAS_WEBHOOK_TOKEN`.
- Com isso, o Asaas pergunta à Influ antes de cada transferência e a Influ só aprova saques que ela mesma pediu.
  Se alguém roubar a chave de API, não consegue tirar dinheiro da conta.

**4. Testar no sandbox (nenhum dinheiro real):**
1. Entre como `marca@influ.app` → Carrinho → a parceria "Sábado do café colonial" está aguardando depósito.
2. Informe um CNPJ válido (pode ser o da empresa) → **Pagar com Pix, boleto ou cartão**.
3. No **sandbox.asaas.com → Cobranças**, abra a cobrança e clique em **Confirmar pagamento** (ou pague com um cartão de teste pelo link).
4. Volte à parceria: em segundos aparece "Depósito confirmado" e a Lari é avisada.
5. Para testar saque: entre como a Lari, cadastre uma chave Pix na Carteira e saque. No sandbox, use uma das chaves Pix fictícias da documentação do Asaas ("Testando transferências").

**5. Indo para produção (quando for cobrar de verdade):**
- Troque `ASAAS_API_KEY` pela chave de **produção** (`$aact_prod_`) e `ASAAS_ENV=production`; refaça os passos 2 e 3 no painel de produção (asaas.com).
- Cadastre uma **chave Pix** na conta Asaas (o QR Code aparece direto na tela).
- Converse com o contador antes: neste modelo o dinheiro entra na conta da Influ e é repassado (veja README 5.19).
- Taxas do Asaas (Pix, boleto, cartão, transferências) saem da conta da Influ.

## 8.8 Conectar as redes (Instagram, TikTok, YouTube, Twitch, Threads, Pinterest) — selo ✓ verificado

O código já está pronto: cada rede aparece em **Meu painel → Redes sociais** assim que as chaves dela estiverem na Vercel.
Em todas, o endereço de retorno (redirect) é: `https://SEU-SITE/api/social/callback/instagram` (ou `tiktok`, `youtube`, `twitch`, `threads`, `pinterest`).

**YouTube (o mais rápido, ~15 min)**
1. console.cloud.google.com → crie um projeto "Influ" → **APIs e serviços → Biblioteca** → ative **YouTube Data API v3**.
2. **Tela de permissão OAuth**: tipo *Externo*, nome Influ, seu e-mail, escopo `youtube.readonly`. Em *Usuários de teste*, adicione os e-mails do piloto (até 100 sem precisar de verificação do Google).
3. **Credenciais → Criar → ID do cliente OAuth → Aplicativo da Web**. Em *URIs de redirecionamento*, cole `https://SEU-SITE/api/social/callback/youtube`.
4. Copie o ID e a chave secreta para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` na Vercel → Redeploy.
5. Para abrir para todo mundo depois: *Publicar app* e pedir a verificação do Google (pede política de privacidade, que já existe em /privacidade).

**Instagram (~30 min + revisão da Meta)**
1. developers.facebook.com → **Criar app** → tipo *Empresa* → adicione o produto **Instagram** → *API com login do Instagram*.
2. Em *Configurar login de empresa*, cole o redirect `https://SEU-SITE/api/social/callback/instagram`.
3. Copie *ID do app do Instagram* e *Chave secreta do app do Instagram* para `INSTAGRAM_APP_ID` e `INSTAGRAM_APP_SECRET`.
4. Enquanto o app está em *Desenvolvimento*, só contas adicionadas como **testadores** (Funções do app → Testadores do Instagram) conseguem conectar. Ótimo para o piloto.
5. Para qualquer criador conectar: peça **Acesso avançado** para `instagram_business_basic` na *Análise do app* (a Meta pede um vídeo mostrando o fluxo e a política de privacidade).
6. Só funciona com conta **profissional** (Criador ou Empresa) — a tela da Influ já explica isso ao criador.

**TikTok (~30 min + revisão do TikTok)**
1. developers.tiktok.com → **Manage apps → Connect an app** → adicione **Login Kit** e os escopos `user.info.basic`, `user.info.profile`, `user.info.stats`.
2. Em *Redirect URI*, cole `https://SEU-SITE/api/social/callback/tiktok` (precisa ser o domínio próprio verificado no TikTok).
3. Copie *Client key* e *Client secret* para `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET`.
4. Antes da aprovação, use o **Sandbox** do TikTok e adicione as contas de teste. Depois, envie para revisão.

**Twitch (~10 min, sem revisão) — streamers**
1. dev.twitch.tv/console → **Register Your Application** → categoria *Website Integration*.
2. *OAuth Redirect URLs*: `https://SEU-SITE/api/social/callback/twitch`.
3. Copie *Client ID* e gere um *Client Secret* → `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`.

**Threads (~20 min + revisão da Meta)**
1. No mesmo developers.facebook.com → **Criar app** → caso de uso **Acessar a API do Threads**.
2. Permissões `threads_basic` e `threads_manage_insights`; redirect `https://SEU-SITE/api/social/callback/threads`.
3. Copie *ID do app do Threads* e a chave secreta → `THREADS_APP_ID` e `THREADS_APP_SECRET`. Em desenvolvimento, só testadores conectam.

**Pinterest (~15 min + revisão)**
1. developers.pinterest.com → **My apps → Connect app**; escopo `user_accounts:read`.
2. Redirect `https://SEU-SITE/api/social/callback/pinterest`; copie *App id* e *App secret key* → `PINTEREST_APP_ID` e `PINTEREST_APP_SECRET`.
3. O app começa com *Trial access* (só a sua conta); peça *Standard access* para liberar a todos.

**Sem conexão oficial (o criador informa o número):** X/Twitter (a API que mostra seguidores é paga, a partir de ~US$ 200/mês), Kwai e Kick (sem API pública de seguidores), Facebook (páginas exigem revisão longa da Meta), LinkedIn e Snapchat (não liberam seguidores de perfis pessoais). Quando alguma abrir, basta adicionar um bloco no `src/lib/social-connect.ts`.

Os números de cada rede conectada se atualizam sozinhos uma vez por dia (na tarefa agendada) e com o botão "Atualizar agora".
Os tokens ficam criptografados no banco; a Influ só pede permissão de **leitura**.

## 8.9 Planos, patrocinados e comunidade

Nada para configurar: tudo funciona com o que já está na Vercel.
- **Planos:** preços e limites ficam em `src/lib/plans.ts` (mude lá e o app inteiro acompanha, inclusive a página `/planos`). A mensalidade sai do saldo da carteira; a tarefa diária renova quem vence. Para dar Pro de cortesia (parceiro, investidor): **Admin → Contas → abrir a conta → ⭐ Pro de cortesia**.
- **Patrocinados:** usam o mesmo destaque pago que já existe. Quem compra destaque aparece no topo e em cards "Patrocinado" (no máx. 1 a cada 6 e 2 por página).
- **Hype:** 3 por semana por conta. Se notar abuso (contas falsas trocando hype), apague as linhas na tabela `hypes` e advirta a conta pela moderação.

## 8.10 Lista de espera e dia do lançamento

**Importante:** a lista de espera de verdade deve rodar num **banco limpo** (um projeto novo no Neon + um projeto novo na Vercel, ou o mesmo projeto sem rodar o seed da demo). Nesse ambiente: **sem** `DEMO_MODE`, `SEED_TOKEN` novo e o **Resend funcionando** (sem e-mail ninguém confirma nem recebe o link de senha).

Antes (pré-lançamento), na Vercel → Environment Variables:
- `WAITLIST_MODE` = `1`
- `LAUNCH_DATE` = a data, ex.: `2026-11-02`
- `MIN_MAIN_NETWORK` = `3000` (mínimo numa única rede principal; abaixo disso a conta entra como 🌱 Semente)
Depois: Redeploy. A home passa a levar para `/lista-de-espera` e o cadastro direto fica fechado. Crie sua conta de admin pelo seed de produção ou direto no banco.

Durante: em **Admin → Lista de espera**, confira as redes (clique no @), aprove os recomendados e faça anotações.

No dia:
1. Baixe o CSV (backup).
2. **Ativar contas** (digite ATIVAR). Cada aprovado recebe o e-mail para criar a senha.
3. Mude `WAITLIST_MODE` para `0` e faça Redeploy: o cadastro normal abre.
4. Alguns dias depois, **Encerrar a lista** (digite APAGAR LISTA).

## 8.11 Facebook, Discord e Telegram (opcionais)
- **Facebook** (seguidores da Página):
  - Em developers.facebook.com, use o mesmo app da Meta, produto **Login do Facebook**.
  - Redirect: `https://SEU-SITE/api/social/callback/facebook`.
  - Permissões `pages_show_list` e `pages_read_engagement` (passam pela revisão da Meta).
  - Na Vercel: `FACEBOOK_APP_ID` e `FACEBOOK_APP_SECRET`.
- **Discord:**
  - Em discord.com/developers/applications → New Application → OAuth2.
  - Redirect: `https://SEU-SITE/api/social/callback/discord`.
  - Copie o Client ID e o Client Secret para `DISCORD_CLIENT_ID` e `DISCORD_CLIENT_SECRET`. Não tem revisão.
- **Telegram:**
  - No Telegram, fale com **@BotFather** → `/newbot` → escolha um nome (ex.: InfluVerificaBot).
  - Na Vercel: `TELEGRAM_BOT_TOKEN` (o token que ele mandar) e `TELEGRAM_BOT_USERNAME` (o @ do robô, sem @).
  - O criador adiciona o robô como admin do canal, e o robô só lê o número de inscritos.
- **Kick:** a API oficial não devolve seguidores, então o Kick entra pela **verificação por print** (Admin → Conferência de redes).

## 9. Seu dia a dia depois disso

| Quero... | Faço... |
|---|---|
| Publicar uma mudança | Edito → GitHub Desktop → *Commit* → *Push origin*. A Vercel publica sozinha. |
| Mudar uma tabela do banco | Altero `src/db/schema.ts` → `npm run db:generate` → faço commit da nova pasta em `drizzle/`. O deploy aplica a mudança. |
| Ver erros do site | Vercel → projeto → **Logs** |
| Testar algo sem afetar o site oficial | Crio uma *branch* no GitHub Desktop e dou push. A Vercel cria um **link de prévia** só para ela. |
| Domínio próprio (`influ.com.br`) | Registro em https://registro.br (cerca de R$ 40/ano) → Vercel → *Settings → Domains*. |

---

## 10. Limites e custos (para responder ao investidor)

| Serviço | Grátis até | Quando pagar |
|---|---|---|
| Vercel Hobby | Uso pessoal/demonstração | **Ao virar negócio (cobrar clientes), os termos exigem o plano Pro** (cerca de US$ 20/mês por pessoa). |
| Neon Free | ~0,5 GB por projeto | Quando o banco crescer ou você quiser backups mais longos (planos pagos a partir de ~US$ 5–19/mês). |
| Groq | Cota grátis com limite por minuto | Com muitos usuários simultâneos, plano pago por uso (centavos por milhão de tokens). |
| Cloudflare R2 | 10 GB guardados por mês | Acima disso, cerca de US$ 0,015 por GB. |

> Confira os preços atuais nos sites de cada serviço antes de colocar no pitch. Eles mudam.

**Frase pronta para o investidor:** "O MVP roda em infraestrutura serverless em São Paulo, com custo próximo de zero até as primeiras centenas de usuários. Ao entrar em operação comercial, o custo fixo é de cerca de US$ 50/mês, e o próximo passo é trocar o pagamento simulado por um provedor com split (Asaas, Mercado Pago ou Stripe Connect)."

---

## Problemas comuns

| Sintoma | Causa provável e solução |
|---|---|
| Build falha em `drizzle-kit migrate` | `DATABASE_URL` errada ou sem `?sslmode=require`. Confira as variáveis e faça *Redeploy*. |
| Erro 500 em toda página, com "AUTH_SECRET" no log | O segredo está faltando, é curto ou ainda é o texto de exemplo. Gere outro (passo 4). |
| Login "funciona", mas volta para a tela de login | Você está acessando por `http://`. Use o link `https://` da Vercel. |
| `/api/admin/seed` responde 401 | O token na URL não bate com `SEED_TOKEN`, ou o token tem menos de 16 caracteres. |
| Primeira página demora uns 2 segundos | O Neon "acorda" depois de alguns minutos parado. É normal no plano grátis. Abra o site 1 minuto antes da reunião. |
| E-mail aparece como **Falhou** no admin | Abra o e-mail para ver o motivo. `403 ... own email address` = falta o `EMAIL_REDIRECT_TO` com o e-mail da sua conta Resend (ou verificar um domínio). |
| Upload de foto falha | O limite é de 3 MB por imagem (o app já reduz a foto antes de enviar). Com R2 ligado, confira as 5 variáveis `R2_*`. |
