# Influ — MVP

Marketplace que conecta **influenciadores e marcas do mesmo nível** (Bronze, Prata, Ouro, Diamante), com chat, contrato, pagamento retido (escrow) e liberação após a entrega. Feito para demonstrar o produto a investidores.

> Pagamentos são **simulados**. Pessoas e marcas da demonstração são **fictícias**.

> 🚀 **Para colocar na internet** (link com HTTPS para mostrar a investidores, grátis): siga o **[DEPLOY.md](DEPLOY.md)**: Vercel + Neon, região São Paulo.

---

## 1. Como rodar no seu computador

### Opção A — Docker (recomendado, um comando)

1. Instale o [Docker Desktop](https://www.docker.com/products/docker-desktop/) e abra-o.
2. Na pasta do projeto, rode:
   ```bash
   docker compose up -d --build
   ```
3. Abra **http://localhost:3000**. Na primeira vez o banco é criado e populado sozinho.

Para desligar: `docker compose down`. Os dados ficam salvos. Para apagar tudo e recriar a demo: `docker compose down -v` e suba de novo.

### Opção B — Desenvolvimento (para estudar e mudar o código)

Precisa do [Node.js 22](https://nodejs.org/) e de um PostgreSQL. O jeito mais fácil é subir só o banco pelo Docker:

```bash
docker compose up -d db          # só o PostgreSQL
cp .env.example .env             # no Windows: copy .env.example .env
npm install
npm run setup                    # cria as tabelas e popula a demo
npm run dev                      # abre em http://localhost:3000 e recarrega ao salvar
```

### Contas de demonstração (senha `influ123`)

| E-mail | Quem é |
|---|---|
| `marca@influ.app` | José, dono da **Padaria do Seu Zé** (Bronze, Joinville) |
| `influencer@influ.app` | **Lari Monteiro**, 8 mil seguidores (Bronze, Joinville) |
| `admin@influ.app` | Equipe Influ — painel com métricas e disputas |

Para recomeçar a demo do zero: `npm run db:reset`.

---

## 2. Ativar a IA (grátis)

1. Crie uma chave em https://console.groq.com/keys
2. Coloque no `.env`: `GROQ_API_KEY="sua-chave"` (no Docker, crie um arquivo `.env` ao lado do `docker-compose.yml` com essa linha).
3. Reinicie o app.

Sem chave, tudo funciona com regras simples. **Toda função de IA tem um plano B** — numa demo ao vivo nada pode quebrar.

| Onde | O que a IA faz | Plano B sem IA |
|---|---|---|
| Busca (`/explorar`) | Transforma "influenciadora fitness de Joinville até R$ 500" em filtros | Dicionário de palavras (nichos, redes, estados) |
| Nova campanha | Escreve o briefing completo a partir de uma frase | Rascunho padrão |
| Chat | Detecta tentativa de negociar/pagar por fora | Expressões regulares (telefone, e-mail, Pix, WhatsApp) |
| Contrato | Resume o que foi combinado no chat na cláusula de escopo | Usa as entregas digitadas |
| Entrega | Compara o que foi entregue com o contratado | Confere se o link é da rede combinada |
| Perfil do influenciador | Explica por que ele combina com a sua marca | Seção não aparece |

O **score de compatibilidade** (o círculo com %) não usa IA: é um algoritmo transparente em `src/lib/match.ts` (nicho 30 pts, rede 20, região 15, nível 10, reputação 15, engajamento 10). Isso é bom para investidor: dá para explicar exatamente como funciona.

---

## 3. Vitrine, rede social e telas do Figma

O visual segue o protótipo do Figma (**INFLU**) no celular e a lógica de cardápio do iFood no computador. As cores são teal vivo, laranja para contratar/pagar e rosa para curtidas e selos.

| Tela | O que tem |
|---|---|
| **Início** (`/painel`) | Pendências, banners de campanhas (como as promoções do iFood), "Serviços em alta", "Top influ", lista de influenciadores com logo redonda, selos ("Destaque", "Mais contratado", "Novo"), chips e nota, "Top marcas", cases e um pedaço do feed |
| **Feed** (`/feed`) | Rede social: publicar com foto, curtir, comentar, compartilhar (copia o link), seguir; abas "Para você" e "Seguindo"; carrosséis de Top influ, Serviços, Top marcas e Ofertas no meio dos posts, como no Figma |
| **Explorar** | Abas Serviços, Influenciadores, Marcas e Campanhas; gaveta de filtros do Figma: organizar por, preço até, plataforma, tags, sexo e idade do público, estado, nível, só favoritos |
| **Serviço** (`/servicos/[id]`) | Foto, tipo e duração, escolha da plataforma, tags, sobre, **adicionais** com preço, prazo em horas ou dias e total calculado na hora; botão Contratar abre a negociação já com tudo preenchido |
| **Anunciar** (`/anunciar`, botão central do celular) | Assistente em 3 passos: título, sobre e imagem; formato, plataforma e tags; prazo (dias/horas), adicionais e preço. Influenciador cria um serviço, marca cria uma campanha; pode publicar no feed junto |
| **Chat** | Cartões "Atenção! Fulano quer fechar por R$ X — Aceitar ou Rejeitar" (aceitar gera o contrato) e cartão "Pagamento efetuado" |
| **Histórico da proposta** | Linha do tempo vertical: solicitação, discussão, acerto, aceite, pagamento guardado, produção, tempo esgotado, entrega, finalizada, pagamento liberado |
| **Carrinho** (`/parcerias`) | Abas Em curso, Finalizado e Cancelado, com foto, rede, valor e "Repetir parceria" |
| **Perfil** | Capa, foto com anel, Mídias (seguidores por rede), Tags, Sobre, Serviços, Publicações, Portfólio e **Estatísticas** (barras por rede, % feminino, rosca de faixa etária) |

As fotos da demonstração (`public/demo`) foram recortadas do próprio Figma do projeto. Serviços e campanhas sem foto ganham uma capa colorida gerada automaticamente.

---

## 4. Perfis e destaque pago

### Perfis completos
Influenciadores e marcas têm foto (ou logo), capa, links das redes, portfólio/cases com imagem e resultado, e contador de visitas. O influenciador informa também o público (gênero, faixa etária, cidade principal) — é o que as marcas mais perguntam. Em **Perfil** aparece um medidor de completude ("Falta: capa, dados do público…").

As imagens são reduzidas no próprio navegador antes do envio e ficam guardadas no banco (tabela `media`), então funcionam igual no seu PC e no Docker.

### Destaque pago (segunda fonte de receita)
Em **/destaque**, influenciadores destacam o perfil e marcas destacam o perfil ou uma campanha. Pagam com o saldo da carteira.

| Nível | 7 dias | 15 dias | 30 dias |
|---|---|---|---|
| Bronze | R$ 29 | R$ 49 | R$ 89 |
| Prata | R$ 69 | R$ 119 | R$ 219 |
| Ouro | R$ 199 | R$ 339 | R$ 619 |
| Diamante | R$ 579 | R$ 979 | R$ 1.779 |

Regras (em `lib/boosts.ts` e `lib/constants.ts`, todas ajustáveis):
- O destaque **não fura os filtros nem os níveis**: só sobe quem já apareceria naquela busca. Isso mantém a busca útil, que é o que traz quem paga.
- **Até 3 destaques por busca.** Se houver mais pagantes, eles se revezam por sorteio a cada busca.
- Sempre com o selo **Destaque**: publicidade tem de ser identificada (CDC e CONAR).
- Comprar de novo enquanto está ativo **soma os dias**.
- Cada destaque mostra **aparições, cliques e taxa de clique** — é o que faz a pessoa comprar de novo.

Onde aparece: topo do feed de influenciadores, topo da lista de campanhas, faixa "Marcas em destaque" no início e na busca dos influenciadores, e recomendações do painel.

### Como a Influ ganha dinheiro
1. **Comissão de 10%** sobre cada parceria concluída (`PLATFORM_FEE_PERCENT`).
2. **Destaque pago** por perfil e por campanha, com preço por nível.

O painel do admin separa a receita por fonte.

---

## 5. Painel de gestão, proteção do chat e relacionamento

### Meu painel (aba "Perfil")
Cada usuário gerencia o que os outros veem, em abas:

| Influenciador | Marca |
|---|---|
| **Dados e imagens**: foto, capa, bio, nichos, público | **Dados e imagens**: logo, capa, descrição, redes, que influenciador procura |
| **Redes sociais**: cada rede com @ e seguidores. A soma define o nível e ele muda sozinho | **Campanhas**: abertas e encerradas, interessados, destacar, encerrar |
| **Serviços**: cada divulgação com rede, formato, duração, prazo e preço. Pode pausar | **Cases**: campanhas que deram certo |
| **Portfólio**: trabalhos anteriores com imagem e resultado | |

Um medidor mostra quanto do perfil está completo e o que falta.

Ao clicar em **Contratar** num serviço, a proposta já vem preenchida com formato, duração e prazo.

### Bloqueio de contato externo (`src/lib/moderation.ts`)
Não existe bloqueio 100%, mas a Influ torna o desvio trabalhoso e arriscado:

1. **Ocultação antes da entrega.** Telefones, e-mails e links de WhatsApp/Telegram são trocados por `[contato oculto pela Influ]` antes de a mensagem chegar ao outro lado. Isso vale também para formas disfarçadas: "quatro sete nove nove…", "fulano arroba gmail ponto com", "47 9.9999.1234".
2. **Frases de desvio também são ocultadas**: "me chama no zap", "vamos pro WhatsApp", "meu número", "fecha por fora".
3. **Aviso antes de enviar.** O chat avisa enquanto a pessoa digita que o contato será ocultado.
4. **Advertências.** Cada ocultação é uma advertência. Na 3ª, o chat fica bloqueado por 24 horas.
5. **Moderação.** Só a moderação (admin) vê o texto original e pode desbloquear. O original nunca é enviado para o outro usuário, nem pela API.
6. **Os mesmos filtros** valem para bio, serviços, campanhas, entregas e avaliações.
7. **Pix e "transferência" geram só um lembrete**, sem advertência, porque podem ser dúvida legítima.

Ajuste em `lib/constants.ts`: `MAX_STRIKES` (advertências até o bloqueio) e `CHAT_BLOCK_HOURS`.

### Cases de sucesso
Parcerias concluídas aparecem no feed (Início, Explorar e página inicial) como "Parcerias que deram certo". Mostram quem fez com quem, a rede, o nível, a nota e um trecho da avaliação. **Nunca mostram valores.**

Só aparecem se **as duas partes autorizarem** na hora de avaliar. A caixa vem marcada e pode ser desmarcada.

### Avaliações por critério
- A marca avalia o influenciador em qualidade do conteúdo, cumprimento do prazo e comunicação.
- O influenciador avalia a marca em clareza do briefing, agilidade na aprovação e comunicação.

Os perfis mostram a média de cada critério e os comentários.

### Histórico, repetir parceria e favoritos
- **Parcerias → Histórico**: todas as parcerias encerradas. O botão **Repetir** abre uma nova proposta com os mesmos termos para a mesma pessoa.
- **Favoritos**: coração nos cards e nos perfis, página "Favoritos" (ícone de coração no topo) e filtro "Só favoritos" na busca.

---

## 6. Roteiro de demo para investidor (5 minutos)

1. **Página inicial** — a escada de níveis explica o conceito em 5 segundos: a padaria fala com a Lari, o banco fala com a Duda.
2. Entre como **marca**. Mostre a **vitrine** do Início (banners, serviços, Top influ, lista estilo iFood) e depois o **Feed**: curta e comente um post. Em *Influenciadores*, busque "gastronomia em Joinville no Instagram" e mostre que perfis Ouro/Diamante não aparecem.
2b. Abra um **serviço**, marque um adicional (o total muda na hora) e clique em **Contratar**. No chat aparece o cartão "Aceitar / Rejeitar".
3. Abra **Parcerias → Café colonial de domingo**. Comece a digitar "vamos pro WhatsApp, meu número é 47 99999-1234" e mostre o aviso aparecendo antes de enviar. Envie e mostre o contato oculto e a advertência. Proteção contra desvio é o maior risco de marketplace e investidores perguntam sobre isso.
4. **Gerar contrato** → **Assinar**. Mostre o código de integridade (SHA-256) e o registro de IP.
5. Abra uma janela anônima como **influencer** → assine. Volte na marca → **Depositar**. O dinheiro fica retido.
6. Influencer → **Enviar entrega** com um link. Marca → **Aprovar**. Mostre a carteira da Lari recebendo 90% e a comissão de 10% da Influ.
7. Mostre o **destaque**: na busca da marca, os 3 primeiros cards têm o selo "Destaque". Entre como influencer → *Perfil* → *Ficar em destaque*, ative 7 dias e mostre a tabela de aparições e cliques.
8. Entre como **admin**: receita por fonte (comissões e destaques), GMV, dinheiro sob custódia, oferta x demanda por nível, mensagens bloqueadas.

### Mostrar pela internet sem pagar hospedagem

Com o app rodando, instale o [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) e rode:

```bash
cloudflared tunnel --url http://localhost:3000
```

Ele gera um link `https://...trycloudflare.com` que funciona no celular do investidor enquanto seu computador estiver ligado. No celular, dá para "Adicionar à tela inicial" e usar como app (é um PWA).

---

## 7. Como o código está organizado

```
src/
├── db/
│   ├── schema.ts        ← TODAS as tabelas do banco (comece por aqui)
│   ├── index.ts         ← conexão com o PostgreSQL
│   └── seed.ts          ← dados de demonstração
├── lib/
│   ├── constants.ts     ← regras de negócio: níveis, taxa, status, formatação de R$
│   ├── deals.ts         ← o coração: ciclo da parceria + escrow + carteira
│   ├── ai.ts            ← todas as funções de IA (Groq) com plano B
│   ├── match.ts         ← score de compatibilidade
│   ├── boosts.ts        ← destaque pago: compra, revezamento, métricas
│   ├── moderation.ts    ← oculta contatos externos (roda no servidor e no navegador)
│   ├── social.ts        ← rede social: posts, curtidas, comentários, seguir
│   ├── vitrine.ts       ← consultas do cardápio: serviços, marcas, banners
│   ├── cases.ts         ← cases de sucesso do feed
│   ├── reviews.ts       ← médias por critério
│   ├── media.ts         ← salva as imagens enviadas
│   ├── search.ts        ← consultas do feed (influenciadores e campanhas)
│   └── auth.ts          ← login com cookie assinado (JWT) e senha com bcrypt
├── app/                 ← cada pasta é uma URL (App Router do Next.js)
│   ├── page.tsx               → /            página inicial
│   ├── login, cadastro        → /login, /cadastro
│   ├── actions.ts             ← "Server Actions": o que os formulários chamam
│   ├── api/deals/[id]/messages → API do chat
│   └── (app)/                 ← área logada (o layout tem o menu)
│       ├── painel             → resumo e pendências
│       ├── explorar           → o "cardápio" (busca)
│       ├── influenciadores/[id], marcas/[id], campanhas/[id]
│       ├── campanhas/nova     → briefing com IA
│       ├── parcerias/[id]     → chat + contrato + pagamento + entrega
│       ├── destaque          → planos e resultados do destaque pago
│       ├── perfil/…          → "Meu painel": dados, redes, serviços/campanhas, portfólio
│       ├── favoritos         → perfis favoritados
│       ├── feed              → rede social
│       ├── servicos/[id]     → página do serviço (contratar com adicionais)
│       ├── anunciar          → assistente em 3 passos
│       ├── parcerias/[id]/historico → linha do tempo da proposta
│       ├── carteira, perfil, admin
└── components/          ← peças visuais reutilizadas (medalha, avatar, formulários)
```

### O caminho de um clique (para entender a stack)

Quando a marca clica em **Depositar**:

1. O formulário em `parcerias/[id]/page.tsx` chama `payEscrowAction` (em `actions.ts`). Não existe uma "API" escrita à mão: o Next.js liga o botão à função no servidor.
2. A action confere quem está logado (`requireUser`) e carrega a parceria (`loadDeal`), que bloqueia quem não participa dela.
3. `payEscrow` em `lib/deals.ts` abre uma **transação** no banco: tira o saldo da marca (só se houver saldo), registra a movimentação e muda o status para `EM_EXECUCAO`. Se qualquer passo falhar, nada é gravado.
4. Uma mensagem de sistema vai para o chat. O chat do influenciador busca novidades a cada 2,5 s e atualiza a tela dele.

### Ciclo da parceria

```
NEGOCIACAO → CONTRATO_PENDENTE → AGUARDANDO_PAGAMENTO → EM_EXECUCAO → ENTREGUE → CONCLUIDA
                                                                          ↓
                                                                       DISPUTA → admin decide
```
Se a marca não responder em 3 dias depois da entrega, o valor é liberado automaticamente (`processAutoReleases`).

### Regra dos níveis

Em `lib/constants.ts`: `influencerTier` (por seguidores), `brandTier` (por verba mensal) e `visibleTiers` — cada nível enxerga o próprio e os vizinhos. Quer que só o mesmo nível se veja? Troque `<= 1` por `=== 0`.

---

## 8. Comandos úteis

| Comando | O que faz |
|---|---|
| `npm run dev` | Roda em modo desenvolvimento |
| `npm run db:push` | Aplica mudanças do `schema.ts` no banco do seu PC (rápido, sem histórico) |
| `npm run db:generate` | Gera um arquivo de migração em `drizzle/` a partir do `schema.ts`. Faça isso antes de publicar uma mudança de tabela |
| `npm run db:migrate` | Aplica as migrações pendentes (a Vercel roda sozinha a cada deploy) |
| `npm run db:reset` | Apaga tudo e recria a demo |
| `npm run typecheck` | Procura erros de tipo no código |
| `npm run build && npm start` | Versão otimizada (produção) |
| `npx drizzle-kit studio` | Abre um visualizador do banco no navegador |

---

## 9. Do MVP para produção (o que dizer ao investidor sobre o próximo passo)

| Hoje (MVP) | Produção |
|---|---|
| Carteira simulada | Provedor com split e custódia: **Asaas**, **Mercado Pago Marketplace** ou **Stripe Connect**. A plataforma não deve guardar o dinheiro na própria conta (custódia de valores é regulada pelo Banco Central). As funções de `lib/deals.ts` passam a chamar a API do provedor. |
| Aceite eletrônico com hash e IP | Assinatura com **ZapSign** ou **Clicksign** (validade jurídica mais forte) |
| Seguidores e engajamento informados pelo usuário | **V2:** conectar as contas pelas APIs oficiais (Instagram Graph API, TikTok, YouTube Data API) para confirmar seguidores, medir engajamento real (curtidas + comentários ÷ seguidores, por post) e dar selo "verificado". O campo `verified` em `social_accounts` já existe para isso. |
| Chat por consulta a cada 2,5 s | WebSocket (Socket.io, Pusher ou Supabase Realtime) |
| Posts só com foto | **V2:** vídeos nos posts e nos serviços (armazenamento + player), notificações em tempo real de curtidas/comentários, feed com recomendação por IA |
| ✅ Já pronto: Vercel + Neon em São Paulo, HTTPS, migrações automáticas, cron de liberação, bloqueio de login após 5 erros ([DEPLOY.md](DEPLOY.md)) | Monitoramento de erros (Sentry) e backups com retenção maior |
| — | Termos de uso, política de privacidade e LGPD; emissão de nota fiscal; revisão do contrato-modelo por advogado |

**Modelo de receita já embutido:** comissão de 10% e destaque pago. Próximas ideias: plano mensal para marcas (buscas ilimitadas, relatórios), selo "verificado" pago, taxa de saque antecipado para influenciadores. As imagens já vão para o Cloudflare R2 quando as variáveis `R2_*` estão configuradas (sem elas, ficam no banco).

---

## 10. Exercícios para aprender com o projeto

1. **Fácil:** mude a comissão para 12% no `.env` e veja o contrato e a carteira mudarem.
2. **Fácil:** adicione o nicho "agro" em `NICHES` (`lib/constants.ts`).
3. **Médio:** adicione um campo `instagramUrl` ao perfil do influenciador (schema → `npm run db:push` → formulário em `perfil/page.tsx` → action).
4. **Médio:** dê mais peso à mesma cidade no score de compatibilidade e veja a ordem do feed mudar.
5. **Médio:** mude `BOOST_SLOTS` para 2 e veja o revezamento dos destaques na busca.
6. **Desafio de negócio:** crie um plano de destaque de 3 dias em `BOOST_PLANS`.
7. **Desafio de IA:** crie em `lib/ai.ts` uma função que sugere um preço justo para a proposta com base em seguidores, engajamento e entregas, e mostre a sugestão em `parcerias/nova`.
