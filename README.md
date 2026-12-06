# Influ

**Marketplace que conecta influenciadores e marcas do mesmo porte (Bronze, Prata, Ouro, Diamante), do primeiro contato ao pagamento: busca, chat, contrato, depósito retido (escrow) e liberação depois da entrega.**

🔗 **No ar:** [influapp.com.br](https://www.influapp.com.br) · Testes de ponta a ponta no GitHub Actions a cada push

A ideia é resolver um problema de quem está começando dos dois lados: a padaria do bairro não consegue pagar um influenciador grande, e o criador com 8 mil seguidores não é visto pelas marcas. A Influ organiza o mercado por nível, então cada um encontra quem cabe no seu orçamento, e a plataforma garante que o dinheiro só é liberado quando a entrega acontece.

## Em resumo

| | |
|---|---|
| **Produto** | Vitrine estilo "cardápio" de serviços e campanhas, rede social com feed, chat com negociação, contrato com aceite eletrônico, escrow, avaliações, agências, cupons rastreáveis, destaque pago, painel admin com métricas e moderação |
| **Modelo de receita** | Comissão de 10% por parceria concluída + destaque pago por nível |
| **Stack** | Next.js 15 (App Router, Server Actions) · React 19 · TypeScript · Tailwind 4 · PostgreSQL com Drizzle ORM · Vercel (São Paulo, gru1) + Supabase Postgres no schema `influ` (sa-east-1) · Docker para rodar local |
| **IA** | Groq (grátis) para busca em linguagem natural, briefing de campanha, resumo do contrato e conferência da entrega. **Toda função de IA tem um plano B sem IA**, para a demo nunca quebrar |
| **Pagamentos** | Asaas (Pix, boleto, cartão, saque por Pix, webhooks idempotentes). Sem a chave, tudo roda simulado |
| **Segurança** | Login com JWT em cookie assinado e bcrypt, bloqueio por tentativas, rate limit por ação, CSP e HSTS, validação dos bytes dos uploads, tokens comparados em tempo constante, controle de acesso testado em e2e ([seção 5.20](#520-segurança-revisão-de-outubro2026)) |
| **Anti-desvio no chat** | Telefones, e-mails, Pix e "me chama no zap", inclusive escritos por extenso, são ocultados antes de chegar ao outro lado ([`src/lib/moderation.ts`](src/lib/moderation.ts)) |
| **Qualidade** | Roteiros de ponta a ponta com Playwright (inclusive um Asaas falso para testar pagamentos), migrações versionadas, registro de erros próprio + Sentry opcional |

O score de compatibilidade entre marca e influenciador é um algoritmo transparente, sem IA, em [`src/lib/match.ts`](src/lib/match.ts): nicho 30 pontos, rede 20, região 15, nível 10, reputação 15, engajamento 10.

> Na demonstração, pessoas e marcas são **fictícias** e os pagamentos são **simulados** enquanto o Asaas não está ligado.
> Para publicar (Vercel + Neon, grátis, com HTTPS), siga o **[DEPLOY.md](DEPLOY.md)**.

O resto deste documento é o manual completo: como rodar, cada funcionalidade e por que ela existe, como o código está organizado e o roteiro de demo para investidores.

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

### Contas de demonstração (rodando local: senha `influ123`)

No site no ar a senha é outra (variável `SEED_PASSWORD`). Para conhecer, use os botões **Marca / Criador / Agência** na tela de login, que entram numa conta de exemplo sem senha.

| E-mail | Quem é |
|---|---|
| `marca@influ.app` | José, dono da **Padaria do Seu Zé** (Bronze, Joinville) |
| `influencer@influ.app` | **Lari Monteiro**, 8 mil seguidores (Bronze, Joinville) |
| `semente@influ.app` | **Bia Rocha**, 🌱 Semente: 1.900 no Instagram (ainda não chegou a 3.000 numa rede) |
| `agencia@influ.app` | **Vibe Talentos**, agência com 12 influenciadores no time (código `AG-VIBE26`) |
| `admin@influ.app` | Equipe Influ — painel com métricas, gráficos e disputas |

Além dessas, a demo gera **153 influenciadores, 63 marcas, 3 agências e 6 meses de histórico** (cerca de 520 parcerias), todos **fictícios** e sempre iguais a cada reset. Os perfis em destaque têm fotos realistas geradas por IA (pessoas que não existem), em `public/demo/criadores`. Assim a vitrine fica cheia e os gráficos do admin têm o que mostrar.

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

## 5.1 Notificações, e-mails e "esqueci minha senha"

**O sino 🔔** (topo da tela) mostra quantos avisos não lidos você tem e se atualiza sozinho a cada 20 segundos. Clicar num aviso leva direto para a tela certa e marca como lido. Todos ficam em **/notificacoes**.

| Momento | Quem é avisado | Sino | E-mail |
|---|---|:-:|:-:|
| Nova proposta / serviço contratado | a outra parte | ✅ | ✅ |
| Nova mensagem no chat | a outra parte | ✅ (agrupa: "+3") | — |
| Proposta aceita (contrato gerado) | quem propôs | ✅ | ✅ |
| Uma parte assinou / as duas assinaram | a outra parte / a marca | ✅ | ✅ |
| Depósito retido | influenciador | ✅ | ✅ |
| Entrega enviada | marca | ✅ | ✅ |
| Pagamento liberado | influenciador | ✅ | ✅ |
| Contestação / disputa resolvida | as partes e os admins | ✅ | ✅ |
| Cancelamento, avaliação, curtida, comentário, novo seguidor | o envolvido | ✅ | — |
| Cadastro (boas-vindas) e senha alterada | a própria pessoa | ✅ | ✅ |

**Por que nem tudo vai por e-mail?** E-mail demais vira spam e a pessoa para de ler. Só os momentos que envolvem **dinheiro, contrato ou uma decisão** saem por e-mail; o resto fica no sino.

**Caixa de saída (admin → ✉️ E-mails enviados):** todo e-mail fica registrado com status *Enviado*, *Simulado* ou *Falhou*, e você vê a prévia exatamente como chegou. Sem configurar o Resend, tudo funciona em modo simulado. Para envio de verdade, veja o **DEPLOY.md, seção 8.1**.

**Esqueci minha senha:** no login, "Esqueci minha senha" envia um link que vale 1 hora e só funciona uma vez. Na demo, o link aparece na caixa de saída do admin.

> 💡 **Conceitos de segurança aplicados (bom para estudar):**
> - o banco guarda só o *hash* do código do link (igual senha), então quem vir o banco não consegue usar o link;
> - a resposta é a mesma exista o e-mail ou não, para ninguém descobrir quem tem conta (*enumeração de usuários*);
> - limite de 3 pedidos por hora;
> - o clique no aviso só redireciona para endereços internos, então ninguém usa o site para mandar pessoas para golpes (*open redirect*);
> - o e-mail é enviado **depois** da resposta (`after()` do Next.js), então o clique não fica esperando o servidor de e-mail.

## 5.2 Limite diário de candidaturas e propostas

Para as marcas não receberem centenas de mensagens genéricas, cada conta pode **iniciar** um número limitado de parcerias por dia:

| Quem | Grátis por dia | Pacote extra |
|---|---|---|
| Influenciador (candidaturas) | 5 | +5 por R$ 4,90 |
| Marca (propostas) | 15 | +5 por R$ 4,90 |

- **Não contam:** conversar numa parceria que já existe e **repetir parceria** (é cliente fiel, a gente quer incentivar).
- O dia vira à meia-noite de Brasília. Os créditos extras não expiram e só são usados depois que a cota grátis acaba.
- Onde aparece: um medidor de "bolinhas" nas telas de candidatura e contratação, e a compra fica na **Carteira → Candidaturas extras**. A receita entra no admin como "Pacotes de candidaturas".
- Os números ficam em `src/lib/quota.ts` (`DAILY_LIMIT` e `CREDIT_PACK`): mude ali para testar outros valores.

## 5.3 Agências ("gerenciado por")

- **Cadastro:** na tela de cadastro, a opção "Sou agência" (ou o link "É agência?" na home).
- **Como o influenciador entra no time:**
  1. A agência convida pelo e-mail e o influenciador aceita em *Meu painel → Agência*.
  2. Ou o influenciador digita o **código da agência** (ex.: `AG-VIBE26`) e entra direto.
- **O que a agência vê:**
  - painel com o time e, para cada pessoa: parcerias ativas e concluídas, quanto recebeu em 90 dias, **taxa de resposta**, **entregas no prazo**, nota e visitas ao perfil;
  - as conversas e etapas de cada parceria, só para leitura;
  - avisos no sino quando alguém do time recebe proposta ou pagamento.
- **Negociar em nome do influenciador:** o influenciador decide, em *Meu painel → Agência*:
  - **Negociar por mim:** a agência conversa no chat, aceita ou altera propostas, gera o contrato, cancela e envia a entrega;
  - **Assinar por mim** (opcional): a agência também assina o contrato.

  Tudo o que a agência faz aparece como **"Vibe Talentos (por Lari Monteiro)"**, e as mensagens dela mostram o nome de quem escreveu. O influenciador **sempre vê tudo** e recebe um aviso a cada passo. A assinatura feita pela agência registra no contrato quem assinou e com que autorização. Confirmar o recebimento de uma permuta e avaliar a marca continuam sendo só do influenciador.
- **Divisão do valor:** qualquer um dos dois propõe a porcentagem da agência (0 a 50% do valor da parceria), e ela só vale quando o **outro aceita**. As telas mostram, num exemplo de R$ 1.000, quanto fica com o influenciador, com a agência e com a Influ.
  - A divisão é **congelada no contrato**: mudar a porcentagem depois não afeta parcerias que já têm contrato.
  - Na liberação do pagamento, a parte da agência cai na **carteira da agência**, e o resto na do influenciador, tudo registrado no extrato.
  - A marca não vê a divisão, porque é um acordo interno entre a agência e o influenciador.
- **Regras:**
  - um influenciador só pode estar em uma agência por vez, e essa regra está garantida no próprio banco;
  - ele pode sair quando quiser;
  - o perfil público mostra o selo "🏢 Gerenciado por…";
  - a agência tem uma página pública com o time dela.

## 5.4 Perto de você

Para influenciadores, a tela de Início mostra **"📍 Perto de você"**: campanhas e marcas da mesma cidade primeiro, depois do mesmo estado. Para os níveis **Bronze e Prata**, essa é a primeira seção da tela, porque o comércio local é o melhor primeiro cliente de quem está começando.

## 5.5 Permuta (e pagamento misto)

Ao propor uma parceria, dá para escolher **💵 Dinheiro**, **🎁 Permuta** (produto ou serviço da marca) ou **os dois**. Na permuta, informa-se o que a marca entrega e o **valor de mercado**, que vai para o contrato.

**Como a Influ audita a permuta**, já que o produto não passa por ela:

| Prova | Como funciona |
|---|---|
| Contrato | O contrato registra a descrição e o valor declarado (cláusulas 4.5 a 4.9), com código de integridade. |
| Taxa em dinheiro | A marca paga à Influ 10% do valor declarado (mínimo R$ 5) no momento em que confirma a permuta. A receita da Influ não depende de o produto ser entregue. |
| Código de permuta | O influenciador recebe um código (ex.: `PX-F3969H`) e mostra na loja; a **marca digita esse código no app**. É a prova mais forte, porque mostra que os dois se encontraram. Ideal para jantar, serviço ou experiência. |
| Envio com comprovante | Se o produto foi enviado, a marca registra o rastreio ou a nota, e o influenciador confirma "Recebi". Sem resposta em 7 dias, o recebimento conta como confirmado (está no contrato). |
| "Não recebi" | O influenciador contesta, a parceria vai para **disputa** com tudo anexado, e o admin decide. |
| Ordem segura | O influenciador **só precisa publicar depois de receber**: o botão de enviar a entrega fica bloqueado até a confirmação. |

Cada etapa registra **quem fez e quando**, com o tipo de confirmação: VOUCHER, INFLUENCER ou AUTOMATICO. Esse é o rastro para auditoria.

> ⚠️ A permuta tem valor econômico e pode ter efeitos fiscais (para a marca e para o influenciador). A cláusula 4.9 avisa isso; vale confirmar com um contador antes de operar com clientes reais.

## 5.6 Aprovação de roteiro

Ao propor ou alterar uma parceria, a marca pode marcar **"📝 Aprovar roteiro antes"**. Isso vira a cláusula 2.1 do contrato. O fluxo fica assim:
1. O influenciador envia o roteiro (texto, cenas, falas).
2. A marca **aprova** ou **pede ajustes**, com um comentário.
3. O botão de enviar a entrega só libera **depois da aprovação**.

Tudo fica registrado no chat e no histórico. Resultado: menos retrabalho e menos disputa, porque a marca não pode contestar o que já aprovou.

## 5.7 Cupom rastreável

- Depois do contrato, a marca cria um cupom exclusivo do influenciador, por exemplo **LARI10** ("10% no café colonial").
- Cada venda com o cupom é registrada de dois jeitos:
  - **no balcão:** a marca digita o valor no cartão do cupom, dentro da parceria;
  - **na loja online:** a loja chama a API com a chave da marca (*Meu painel → Cupons e integração*):
    ```bash
    curl -X POST https://SEU-SITE/api/cupons/vendas \
      -H "Authorization: Bearer influ_xxx" -H "Content-Type: application/json" \
      -d '{"cupom":"LARI10","valor":129.90,"pedido":"#1042"}'
    ```
- A parceria mostra o número de vendas, o total vendido e o **retorno** (vendas ÷ valor pago).
- O perfil do influenciador mostra "Vendas com o cupom" no quadro **Comprovado na Influ**.

## 5.8 Prova de resultado

Sete dias depois da entrega, o influenciador recebe um pedido no sino, por e-mail e por WhatsApp para enviar os números da publicação (alcance, visualizações, curtidas, comentários, cliques) com o **print das estatísticas**. A marca vê o **custo por mil pessoas alcançadas** e o **custo por clique**. Isso alimenta o perfil ("Alcance médio por publi") e o admin ("Alcance comprovado").

## 5.9 Parceria mensal (embaixador)

A marca marca **"🔁 Parceria mensal"**, e o contrato ganha a cláusula 8-A, de renovação automática. Quando um ciclo é concluído, o próximo já é criado assinado (ciclo 2, 3…), e a marca só precisa fazer o novo depósito. Qualquer parte pode clicar em **"Encerrar renovação"**: o ciclo atual termina normalmente e não há próximo.

## 5.10 Campanhas com várias vagas (tela "Vagas")

Tudo que tem mais de um criador fica em **Vagas** (`/vagas`), com dois tipos bem separados:

| | 🎉 Evento ou ação em grupo (`/collabs`) | 📣 Divulgação em escala (`/distribuidas`) |
|---|---|---|
| Para quê | Algo que acontece **junto**: inauguração, evento, viagem | A **mesma** divulgação feita por muitos criadores, cada um no seu perfil |
| Como entra | Criador se candidata, marca escolhe | Criador entra direto (vaga já paga) ou a marca escolhe |
| Pagamento | Uma parceria por pessoa | Verba única reservada antes; sobra volta para a marca |
| Plano | Grátis | Pro |

### Evento em grupo

- A marca cria em **Início → Collab em grupo** (ou em `/collabs/nova`): nome da ação, entregas, **número de vagas**, valor por vaga e data.
- Os criadores do nível certo veem a collab no Início e no Feed e se candidatam. Cada candidatura vira **uma parceria normal**, com contrato, depósito, entrega e pagamento individuais, e conta como 1 candidatura do dia.
- Quem participa entra no **chat do grupo**, com a mesma proteção contra telefone e e-mail do chat da parceria.
- Se alguém desistir, os outros seguem normalmente.

## 5.11 Avisos por WhatsApp

Em *Meu painel → Dados*, a pessoa informa o celular e **aceita** receber avisos. Os momentos importantes (proposta, contrato, pagamento, entrega, resultado) passam a ir também por WhatsApp. Sem a configuração da Meta, as mensagens ficam em modo simulado na caixa de saída do admin; o passo a passo está no DEPLOY.md, seção 8.2. O número nunca aparece para ninguém.

## 5.12 Indique e ganhe

Cada conta tem um link (*menu do avatar → Indique e ganhe*):
- quem se cadastra por ele ganha **+5 candidaturas extras**;
- quem indicou ganha **+10** quando o indicado **conclui a primeira parceria**. Pagar no cadastro seria convite para contas falsas.

Contas de demo: o código da Lari é `LARI-DEMO`, e o da padaria é `PADARIA-DEMO`.

## 5.13 Perfil do influenciador (mídia kit)

O perfil virou um **mídia kit vivo**:
- capa grande e o cardápio de serviços em lista, com foto, prazo e preço;
- as seções Resultados, Público, Portfólio, Avaliações e Publicações;
- uma coluna fixa com o preço inicial e os botões Contratar/Propor.

O destaque é o quadro **"Comprovado na Influ"**: ele separa o que o criador **informou** (seguidores, público) do que a plataforma **registrou** (parcerias concluídas, entregas no prazo, taxa de resposta, alcance com print, vendas por cupom, marcas que voltaram). Taxas só aparecem quando há dados suficientes para não enganar ninguém.

## 5.14 Analytics do admin

Entrando como admin, o painel mostra:
- receita por mês, separada por fonte (comissões, destaques e pacotes);
- GMV por mês;
- novos cadastros por mês (influenciadores × marcas);
- o funil das parcerias (proposta → contrato → pagamento → concluída);
- os nichos que mais movimentam e o volume por nível;
- os indicadores de saúde do marketplace: comissão efetiva, ticket médio, % de marcas que recontratam, % de influenciadores que respondem, dias até concluir, **liquidez** (campanhas abertas que receberam candidatos) e influenciadores gerenciados por agências.

Cada gráfico tem a dica ao passar o mouse e um "Ver em tabela". O mês atual aparece com * porque ainda não terminou.

---

## 5.15 Termos, Privacidade e LGPD

- **/termos** e **/privacidade**: páginas públicas com um resumo em linguagem simples no topo e o texto completo embaixo.
  Os dados da empresa vêm de variáveis `LEGAL_*` (veja DEPLOY.md 8.3); hoje já vêm preenchidos com a Rico de Seguidores Agências de Publicidade Ltda (CNPJ 66.720.677/0001-02) direto em `src/lib/legal.ts`.
- **Cadastro** só passa com a caixa "Tenho 18 anos ou mais e aceito…" marcada (conferido também no servidor). Guardamos versão e data do aceite.
- **Versão nova dos Termos** (`TERMS_VERSION` em `src/lib/legal.ts`): quem entrar depois disso passa uma vez por **/aceitar-termos**.
- **Privacidade e dados** (menu da foto → Privacidade e dados, rota `/conta`): baixar todos os seus dados em JSON e **excluir a conta**
  (pede a senha + digitar EXCLUIR; bloqueia se houver parceria em andamento ou saldo). Excluir apaga/anonimiza dados pessoais
  e mantém contratos e pagamentos (obrigação legal), mostrando "Conta excluída".
- **Aviso de cookies**: só cookies essenciais, então é um aviso simples com "Entendi".

## 5.16 Primeiros passos (conta nova)

No topo do Início (e do painel da agência) aparece um card com o progresso e os próximos passos de cada tipo de conta
(foto, bio, primeiro serviço/campanha, primeira proposta…). Cada passo é conferido no banco e se completa sozinho.
O card some quando tudo estiver feito ou quando a pessoa clica em **Esconder**. As telas vazias explicam o que fazer em seguida.
Formulários que dão erro **não apagam mais** o que a pessoa digitou.

## 5.17 Erros, testes automáticos e backup

- **Erros**: qualquer falha no servidor ou no navegador vira um registro em **Admin → 🛠️ Erros** (agrupado, com onde aconteceu)
  e, se `SENTRY_DSN` estiver configurado, também vai para o Sentry com alerta por e-mail. O usuário vê uma tela amigável, não uma página quebrada.
- **Testes**: 10 roteiros de ponta a ponta em `tests/e2e/` (Playwright) rodam a cada push no GitHub Actions. Local: `npm run test:e2e`.
- **Backup**: backups do Supabase + backup semanal criptografado pelo GitHub Actions (liga com 2 segredos, DEPLOY.md 8.6).

## 5.18 Imagens ilustrativas na demo

Todo perfil fictício sem foto ganha **avatar ilustrado** (influenciadores), **logo** (marcas e agências) e **capa** com o tema do nicho.
São geradas na hora pela rota `/api/img/...` (código em `src/lib/illustrations.ts`), sem depender de site de fotos.
Não usamos fotos de pessoas reais em perfis inventados (seria usar o rosto de alguém sem autorização).
Só contas da demo (e-mails `...influ.app`) recebem ilustração; quem se cadastra de verdade usa a própria foto.
No site já publicado, sem apagar nada: `/api/admin/seed?token=SEU_SEED_TOKEN&ilustrar=1`.

## 5.19 Pagamentos reais (Asaas)

Ligado quando existe `ASAAS_API_KEY` (passo a passo no DEPLOY.md 8.7). Sem ela, tudo continua simulado como antes.

- **Depósito da parceria**: se o saldo da marca não cobre, a tela pede CPF/CNPJ e gera uma cobrança (Pix com QR Code e copia e cola, ou boleto/cartão pelo link do Asaas). Quando o pagamento cai, o valor entra no saldo e o **depósito retido é feito sozinho**.
- **Recarga** da carteira pelo mesmo caminho.
- **Saque via Pix** para a chave cadastrada (CPF, CNPJ, e-mail, celular ou aleatória, validada antes). O valor sai do saldo na hora; se o banco recusar, volta sozinho.
- **Avisos do Asaas** em `/api/webhooks/asaas` (com token e à prova de aviso repetido) e **validação de saque** em `/api/webhooks/asaas/saque`.
- Se o aviso não chegar, a tela confere direto no Asaas a cada poucos segundos.
- Testado com um **Asaas falso** (`tests/e2e/fake_asaas.mjs`), que roda junto nos testes automáticos.

**Modelo do dinheiro (MVP):** a marca paga para a conta Asaas da Influ, a Influ guarda (é o "retido") e repassa por Pix no saque.
É o jeito mais simples de começar, mas tem implicações fiscais (o valor inteiro entra na conta da empresa).
**Próximo passo quando houver volume:** criar uma subconta Asaas para cada criador e usar **split com Conta Escrow**
(o Asaas segura a parte do criador até a Influ liberar). Assim o dinheiro do criador nunca passa pela conta da Influ.
Decidir com o contador.

## 5.20 Segurança (revisão de outubro/2026)

- **Cabeçalhos**: CSP (scripts só do próprio site, sem iframe de terceiros, formulários só para o próprio site), HSTS, nosniff, Referrer-Policy.
- **Sessões**: trocar a senha ou excluir a conta derruba todos os logins antigos; em Privacidade e dados há "Sair de todos os outros aparelhos".
- **Senhas**: mínimo de 8 caracteres; bloqueio por e-mail (5 erros) e freio por rede (40 tentativas em 15 min).
- **Freio contra abuso** (tabela `rate_limits`): cadastro, "esqueci a senha", chat, collab, cobranças, saques, API de cupons, exportação de dados e relatório de erros.
- **Uploads**: só JPG/PNG/WEBP de verdade (confere os bytes do arquivo, não só o nome); imagens servidas com `nosniff` e sandbox.
- **Links**: site, redes, portfólio e entrega só aceitam `http(s)` (bloqueia `javascript:`).
- **Tokens** (webhook, cron, seed) comparados em tempo constante; `reset` da demo bloqueado com pagamentos de produção ligados.
- **Acesso**: toda parceria, chat, cupom, collab e vínculo de agência confere se a pessoa faz parte (testado em `e2e12_seguranca.py`).
- **Dependências**: `npm audit` sem vulnerabilidades no que vai para produção (o aviso restante é do `drizzle-kit`, só usado no seu PC/build).

**Antes de abrir para usuários reais:** tire `DEMO_MODE=1` da Vercel (ele permite zerar o banco pelo link do seed) e troque o `SEED_TOKEN`.

## 5.21 Admin de verdade: contas e moderação

- O admin tem menu próprio (Painel, Contas, Pagamentos, Erros, Mensagens), sem opções de marca/influencer.
- **Contas** (`/admin/usuarios`): busca por nome, e-mail, @ ou empresa; filtros por tipo, situação e advertências.
- Na conta: números, mensagens bloqueadas pelo anti-desvio, parcerias, histórico e a escada **advertir → suspender (1 a 90 dias) → banir**, além de reativar e excluir (LGPD).
  Tudo pede motivo, avisa a pessoa por e-mail e fica registrado (quem, quando, por quê). Suspensa/banida não entra e some das buscas.

## 5.22 Menores de idade (13 a 17 anos)

- Cadastro de criador pede a data de nascimento. Menos de 13: não pode. De 13 a 17: dados do responsável (nome, e-mail, CPF, parentesco).
- O responsável recebe um link e **autoriza a conta** (confere nome e CPF). Até lá o perfil não aparece e o menor não negocia.
- Em **cada contrato**, depois da marca e do menor, o **responsável também assina** pelo link do e-mail. Só então vai para o depósito.
- O contrato identifica o responsável e proíbe conteúdo impróprio (álcool, apostas, tabaco, armas, adulto). O perfil mostra o selo "Menor de idade · autorizado pelo responsável".

## 5.23 Comissão mínima e regras de saque

- Comissão: 10% com **mínimo de R$ 5** por parceria em dinheiro (aparece no contrato).
- Saque: **mínimo R$ 50**; **1 saque grátis por semana**, os seguintes na mesma semana custam R$ 2 (repasse da tarifa do Asaas).

## 5.24 Serviços x Campanhas

- **Serviço** = o criador anuncia o que vende (preço e prazo fechados) → a **marca compra**.
- **Campanha** = a marca anuncia o que precisa (orçamento) → o **criador se candidata**.
- Por isso a marca vê no menu "Serviços prontos" e "Influenciadores"; o criador vê "Campanhas" e "Marcas". Cada aba do Explorar explica o que é.

## 5.25 Redes sociais conectadas (selo ✓ verificado)

- Instagram, TikTok e YouTube por login oficial (OAuth): seguidores confirmados pela rede, atualização diária, número travado para edição, tokens criptografados.
- Cada rede liga sozinha quando as chaves do app dela estiverem configuradas (DEPLOY.md 8.8). Testado com redes falsas (`tests/e2e/fake_social.mjs`).

## 5.26 Planos (Grátis x Pro) — o que cada conta vê e faz

- Tudo em `src/lib/plans.ts`: limites por tipo de conta (criador/marca) e plano. A página pública **/planos** mostra a comparação, a tabela **"Quem vê o quê"** e **"Como a Influ ganha dinheiro"** — pronta para o pitch.
- Princípio: **a comissão é igual para todos**; o Pro compra ferramentas e volume (mais candidaturas/propostas, campanhas, agendamento, público completo dos criadores, quem salvou seu perfil, IA, desconto no destaque).
- Mensalidade: Criador Pro R$ 29,90, Marca Pro R$ 99, debitada do saldo; renova pela tarefa diária. Admin vê **MRR** e conversão; pode dar Pro de cortesia.

## 5.27 "Sobre" com IA e campanhas agendadas

- Campo **Sobre** (resumo de 1 frase, aparece nos cards) e botão **✨ Melhorar com IA**, que organiza o rascunho sem inventar nada (sem chave da IA, arruma com regras). Limite diário pelo plano.
- **Agendar publicação** (Marca Pro): a campanha fica pronta e só aparece para os criadores na data marcada. Antes disso some da busca, da vitrine e até do link direto; dá para "Publicar agora" ou mudar a data.

## 5.28 Patrocinados, hype e conversa entre criadores

- **Patrocinado:** card nativo entre os resultados (máx. 1 a cada 6 e 2 por página), sempre marcado e com "por que?". Vem de quem comprou destaque; sem anúncios de fora nem rastreamento.
- **Hype da comunidade:** 3 por semana, 1 por perfil, vale 7 dias; não vale para si mesmo, conta nova ou parceiro com parceria em andamento. Aparece na faixa **🔥 Em alta pela comunidade**, separada do destaque pago.
- **Conversa entre criadores:** só por convite de collab aceito, com o filtro anti-contato. Menores ficam de fora. Marca↔marca não existe (risco de desvio).
- **Mais redes:** Twitch, Threads e Pinterest com conexão oficial; Facebook, Kwai, X, LinkedIn, Snapchat e Kick como "informado". Streaming aparece agrupado.

## 5.29 Catálogo de produtos da marca

- Aba **Meu painel → Produtos** (opcional): foto, nome, preço, link e uma frase. Sem estoque nem checkout — a Influ não vende o produto, ajuda a divulgar.
- Ao criar campanha (nos dois fluxos), a marca marca **quais produtos entram**; eles aparecem na página da campanha e vão para as entregas da proposta (e daí para o contrato).
- Na **permuta**, "Escolher do catálogo" preenche o que será entregue e o valor de mercado.
- **Duplicar campanha** cria uma cópia (com os produtos) para separar uma ação por produto, se a marca quiser.
- Perfil público da marca ganha a vitrine **Produtos da marca**. Limite: 10 no Grátis, 500 no Pro.

## 5.30 Campanha distribuída (Marca Pro)

- Uma verba dividida entre **muitos micro e pequenos criadores, de qualquer nível** — a marca Diamante alcança o Bronze sem "garimpar" um a um (a regra de níveis da busca continua valendo; aqui é o criador que entra na oferta).
- A marca define valor por criador, vagas, níveis, região, prazo e modo de entrada (**automático** ou **eu escolho**), assina **um termo de adesão** e a verba total fica reservada.
- Cada criador que entra assina o mesmo termo e a **vaga já começa paga** (parceria em "Pago · em produção"). Daí segue o fluxo normal de entrega e liberação.
- Painel único (`/distribuidas/[id]`): vagas, entregas para aprovar **em lote**, verba livre, alcance, custo por mil views; candidatos aprovados/recusados em lote; vaga com prazo vencido é cancelada e devolvida; **encerrar** devolve o que sobrou.
- Criadores veem as vagas em **Início → 🧩 Vagas pagas para o seu nível** e em `/distribuidas`. Menores de idade ficam de fora nesta versão.

## 5.31 Lista de espera (pré-lançamento)

- Página pública **`/lista-de-espera`** (criador ou marca). Parte obrigatória curta + parte "quanto mais completo, melhor" (redes com @ e seguidores, nichos, preço, permuta, verba, ideia de campanha...). Marcas também informam suas redes (opcional). Menores informam o responsável.
- Confirmação por e-mail → **`/lista-de-espera/confirmar`** mostra a posição na fila, a contagem regressiva e o **link de indicação**: cada indicado que confirma faz a pessoa subir 10 posições; se um indicado virar conta, quem indicou ganha **7 dias de destaque grátis** na ativação.
- **Rede principal:** para fechar parcerias, o criador precisa de **3.000 numa única rede principal** (`MIN_MAIN_NETWORK`). Quem está abaixo é ativado como **🌱 Semente** (veja 5.32).
- **Admin → Lista de espera** (`/admin/lista`): números, cidades e nichos, filtros, links clicáveis para conferir as redes, ⭐ recomendados (e-mail confirmado + mínimo + 60% do perfil), aprovação em lote, anotações e **CSV**.
- **🚀 Ativar contas**: cria a conta de cada aprovado com perfil e redes já preenchidos e manda "Sua conta está pronta, crie sua senha" (link de 7 dias). Os Termos aceitos no pré-cadastro já valem. Ninguém recebe senha por e-mail.
- **🗑 Encerrar a lista**: depois do lançamento, apaga todos os pré-cadastros (as contas ativadas continuam).
- **`/como-funciona`**: demonstração pública passo a passo (criador e marca) com telas de exemplo, sem precisar de conta.
- Variáveis: `WAITLIST_MODE=1` (home leva para a lista e o cadastro fecha), `LAUNCH_DATE=AAAA-MM-DD`, `MIN_MAIN_NETWORK`.

## 5.32 🌱 Semente, desafios, afiliados e verificação por print

- **Rede principal (entrada):** o criador precisa de **3.000 numa única rede principal**: Instagram, TikTok, YouTube, Twitch, Kwai ou Kick (`MIN_MAIN_NETWORK`). A soma de redes pequenas não vale. O **nível** (Bronze, Prata...) continua pela soma de todas as redes.
- **🌱 Semente:** quem ainda não chegou entra mesmo assim.
  - **O que faz:** feed, hype, indicação, **desafios** e **afiliados**.
  - **O que ainda não faz:** parceria paga, serviços, busca das marcas e destaque pago.
  - **No painel:** barra de progresso ("faltam X no Instagram").
  - **Promoção automática:** acontece quando a rede principal passa de 3.000, com aviso.
  - **Regra mais rígida (opcional):** `REQUIRE_VERIFIED_MAIN=1` faz valer só rede conectada ou conferida.
- **🏆 Desafios abertos** (`/desafios`):
  - A marca lança o desafio: regras, prêmio opcional e prazo. Limite de 2 desafios no ar no Grátis e 10 no Pro.
  - Qualquer criador posta e envia o link, até 3 por semana.
  - A marca escolhe os **destaques**, que viram selo no perfil. Não há contrato nem pagamento.
- **🔗 Afiliados** (`/afiliados`):
  - A marca abre um programa: o cliente ganha X e o criador ganha Y% de cada venda.
  - O criador pega o próprio cupom.
  - Cada venda registrada (no balcão ou pela API da loja) gera a comissão.
  - "Pagar comissões" tira o valor da carteira da marca e credita os criadores. A Influ fica com a taxa (`PLATFORM_FEE_PERCENT`).
- **Verificação por print:**
  - Vale para as redes sem conexão oficial: Kwai, Kick, X, Snapchat e LinkedIn.
  - O criador sobe um print do perfil e o admin confere em **Admin → Conferência de redes**.
  - Aprovado, a rede ganha o selo "✓ conferido".
  - Se o número ou o @ mudar, o selo some.
- **Novas conexões:**
  - **Facebook:** seguidores da maior Página.
  - **Discord:** membros dos servidores de que a pessoa é dona.
  - **Telegram:** o robô vira admin do canal e lê os inscritos.
  - **YouTube com inscritos ocultos:** mostra um aviso em vez de 0.
- **Nome certo do público:** inscritos (YouTube, Telegram), membros (Discord), seguidores (demais).
- **Vagas (evento em grupo e divulgação em escala):** a marca só chama criadores do **nível dela para baixo**.

## 6. Roteiro de demo para investidor (5 minutos)

1. **Página inicial** — a escada de níveis explica o conceito em 5 segundos: a padaria fala com a Lari, o banco fala com a Duda.
2. Entre como **marca**. Mostre a **vitrine** do Início (banners, serviços, Top influ, lista estilo iFood) e depois o **Feed**: curta e comente um post. Em *Influenciadores*, busque "gastronomia em Joinville no Instagram" e mostre que perfis Ouro/Diamante não aparecem.
2b. Abra um **serviço**, marque um adicional (o total muda na hora) e clique em **Contratar**. No chat aparece o cartão "Aceitar / Rejeitar".
3. Abra **Parcerias → Café colonial de domingo**. Comece a digitar "vamos pro WhatsApp, meu número é 47 99999-1234" e mostre o aviso aparecendo antes de enviar. Envie e mostre o contato oculto e a advertência. Proteção contra desvio é o maior risco de marketplace e investidores perguntam sobre isso.
4. **Gerar contrato** → **Assinar**. Mostre o código de integridade (SHA-256) e o registro de IP.
5. Abra uma janela anônima como **influencer** → assine. Volte na marca → **Depositar**. O dinheiro fica retido.
6. Influencer → **Enviar entrega** com um link. Marca → **Aprovar**. Mostre a carteira da Lari recebendo 90% e a comissão de 10% da Influ.
7. Mostre o **destaque**: na busca da marca, os 3 primeiros cards têm o selo "Destaque". Entre como influencer → *Perfil* → *Ficar em destaque*, ative 7 dias e mostre a tabela de aparições e cliques.
8. Entre como **admin**: receita por mês nas três fontes, GMV crescendo, funil, recontratação e liquidez. São os números que o investidor vai perguntar. Diga que **a demo é fictícia** e que esses são os indicadores que você vai acompanhar com usuários reais.
9. Entre como **agência** (`agencia@influ.app`): o time com os números de cada um, as permissões e a divisão combinada. Abra uma parceria de alguém que liberou "negociar" e escreva no chat: aparece do lado do influenciador, com o nome da agência. É a terceira fonte de receita (assinatura para agências) no pitch.
10. Como **marca**, proponha uma **permuta** para a Lari ("café colonial para 2"). Depois de assinada, mostre o código de permuta na tela dela e valide esse código na tela da marca. É a resposta pronta para a pergunta "como vocês garantem a permuta?".
11. Abra **/planos** (sem login): Grátis x Pro, "Quem vê o quê" e as 4 fontes de receita. Depois entre como `studiovittapilates@demo.influ.app` (marca **Pro**) e mostre a campanha **agendada** e o público completo de um criador; compare com a Padaria (Grátis), onde o público aparece trancado.
12. No Explorar, aponte o card **Patrocinado** e no Início a faixa **🔥 Em alta pela comunidade**: "engajamento gratuito separado do que é pago".
13. Como Padaria, abra **Meu painel → Produtos**, crie uma campanha marcando 2 produtos e mostre que eles aparecem para o criador e entram na proposta. Numa nova proposta, escolha **Permuta → Escolher do catálogo**.
14. Entre como **admin** e abra `/distribuidas/dist-demo-diamante`: uma marca Diamante pagando 40 criadores Bronze/Prata, com entregas, alcance e custo por mil no mesmo painel. Depois, como Studio Vitta, aprove candidatos em lote em "Desafio 7 dias de pilates".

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
| ✅ Já pronto: Vercel + Supabase Postgres, HTTPS, migrações automáticas, cron de liberação, bloqueio de login após 5 erros ([DEPLOY.md](DEPLOY.md)) | Monitoramento de erros (Sentry) e backups com retenção maior |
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
