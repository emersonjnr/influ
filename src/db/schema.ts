// ============================================================
// INFLU — modelo de dados (Drizzle ORM + PostgreSQL)
// Cada pgTable vira uma tabela no banco.
// Depois de mudar este arquivo, rode: npm run db:push (seu PC)
// e npm run db:generate (cria a migração que a Vercel aplica no deploy)
// Valores em dinheiro são sempre guardados em CENTAVOS (inteiros),
// para evitar erros de arredondamento.
// ============================================================
import {
  pgTable, pgEnum, text, integer, real, boolean, timestamp, index, uniqueIndex, jsonb, customType,
} from "drizzle-orm/pg-core";

// tipo binário do Postgres (bytea) para guardar imagens dentro do próprio banco
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
import { relations, sql } from "drizzle-orm";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const roleEnum = pgEnum("role", ["INFLUENCER", "BRAND", "ADMIN", "AGENCY"]);

// Níveis: marca e influencer só se enxergam no mesmo nível ou em níveis vizinhos.
export const tierEnum = pgEnum("tier", ["BRONZE", "PRATA", "OURO", "DIAMANTE"]);

// Ciclo de vida de uma parceria (o "pedido" do nosso iFood)
export const dealStatusEnum = pgEnum("deal_status", [
  "NEGOCIACAO",           // conversa e ajuste de valor/escopo
  "CONTRATO_PENDENTE",    // contrato gerado, aguardando as 2 assinaturas
  "AGUARDANDO_PAGAMENTO", // assinado, marca precisa depositar
  "EM_EXECUCAO",          // dinheiro retido (escrow), influencer produzindo
  "ENTREGUE",             // influencer enviou a publicação
  "CONCLUIDA",            // marca aprovou, dinheiro liberado
  "DISPUTA",              // marca contestou, admin decide
  "CANCELADA",
]);

export const txTypeEnum = pgEnum("tx_type", [
  "RECARGA",   // marca coloca saldo (Pix simulado)
  "RETENCAO",  // valor sai do saldo da marca e fica preso na parceria
  "LIBERACAO", // valor liberado para o influencer
  "TAXA",      // comissão da plataforma
  "ESTORNO",   // devolução para a marca
  "SAQUE",     // influencer retira (simulado)
  "DESTAQUE",  // compra de destaque no feed (receita da Influ)
  "CREDITOS",  // pacote de candidaturas extras (receita da Influ)
  "TAXA_PERMUTA", // taxa da Influ sobre uma permuta, paga em dinheiro pela marca
  "ASSINATURA",   // mensalidade do plano Pro (receita recorrente da Influ)
  "COMISSAO",     // comissão de afiliado (cupom) paga pela marca ao criador
]);

// O que está sendo destacado: o perfil do usuário ou uma campanha específica
export const boostKindEnum = pgEnum("boost_kind", ["PERFIL", "CAMPANHA"]);

export type Addon = { name: string; price: number }; // price em centavos
export type MessageMeta = { amount?: number; title?: string; state?: "aberta" | "aceita" | "recusada" | "substituida"; by?: string };
export type SocialLinks = Partial<Record<"INSTAGRAM" | "TIKTOK" | "YOUTUBE" | "KWAI" | "X" | "TWITCH" | "FACEBOOK" | "THREADS" | "PINTEREST" | "LINKEDIN" | "SNAPCHAT" | "KICK" | "DISCORD" | "TELEGRAM" | "SITE", string>>;

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: roleEnum("role").notNull(),
  avatarUrl: text("avatar_url"),
  coverUrl: text("cover_url"),
  city: text("city"),
  state: text("state"), // UF, ex: SC
  balance: integer("balance").default(0).notNull(), // saldo disponível (centavos)
  // anti-desvio: advertências por tentar levar a negociação para fora
  strikes: integer("strikes").default(0).notNull(),
  chatBlockedUntil: timestamp("chat_blocked_until", { withTimezone: true }),
  // candidaturas/propostas extras compradas (usadas quando o limite diário acaba; não expiram)
  extraCredits: integer("extra_credits").default(0).notNull(),
  // WhatsApp: só recebe se informar o número E aceitar (LGPD: consentimento explícito)
  phone: text("phone"),
  whatsappOptIn: boolean("whatsapp_opt_in").default(false).notNull(),
  // Indique e ganhe
  referralCode: text("referral_code").unique(),
  referredById: text("referred_by_id"),
  signupSource: text("signup_source"), // de onde veio o cadastro (?origem=panfleto, instagram…)
  referralRewardedAt: timestamp("referral_rewarded_at", { withTimezone: true }), // quando quem indicou ganhou o bônus
  // LGPD: versão dos Termos/Privacidade que a pessoa aceitou (muda a versão → pedimos aceite de novo)
  termsVersion: text("terms_version"),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  // primeira experiência: quando a pessoa fechou o "primeiros passos" do painel
  onboardingDismissedAt: timestamp("onboarding_dismissed_at", { withTimezone: true }),
  // conta excluída a pedido (dados pessoais apagados; parcerias antigas ficam por obrigação legal/fiscal)
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  // pagamentos reais (Asaas): CPF/CNPJ de quem paga, chave Pix de quem recebe
  taxId: text("tax_id"),                 // só números
  pixKey: text("pix_key"),
  pixKeyType: text("pix_key_type"),      // CPF | CNPJ | EMAIL | PHONE | EVP
  asaasCustomerId: text("asaas_customer_id"),
  // aumenta quando a senha muda ou a conta é excluída: todos os logins antigos deixam de valer
  sessionVersion: integer("session_version").default(0).notNull(),
  // moderação: ATIVO | SUSPENSO (até suspendedUntil) | BANIDO
  status: text("status").default("ATIVO").notNull(),
  suspendedUntil: timestamp("suspended_until", { withTimezone: true }),
  statusReason: text("status_reason"),
  // MENORES DE IDADE (13 a 17): precisam da autorização de um responsável legal
  birthDate: text("birth_date"),                 // AAAA-MM-DD
  guardianName: text("guardian_name"),
  guardianEmail: text("guardian_email"),
  guardianTaxId: text("guardian_tax_id"),        // CPF do responsável (só números)
  guardianRelation: text("guardian_relation"),   // Mãe | Pai | Tutor(a) legal
  guardianConsentAt: timestamp("guardian_consent_at", { withTimezone: true }),
  guardianConsentMeta: text("guardian_consent_meta"), // IP e navegador no momento da autorização
  guardianToken: text("guardian_token"),         // hash do link enviado ao responsável
  guardianTokenExpiresAt: timestamp("guardian_token_expires_at", { withTimezone: true }),
  // PLANO: GRATIS ou PRO. O Pro vale até planUntil; renova sozinho (saldo da carteira) se planAutoRenew
  plan: text("plan").default("GRATIS").notNull(),
  planUntil: timestamp("plan_until", { withTimezone: true }),
  planAutoRenew: boolean("plan_auto_renew").default(true).notNull(),
  createdAt: createdAt(),
});

// Cobranças reais (Pix, boleto, cartão) feitas pelo Asaas. Quando o pagamento cai,
// o valor entra no saldo da pessoa e, se for de uma parceria, o depósito é feito sozinho.
export const payments = pgTable("payments", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  dealId: text("deal_id").references(() => deals.id),
  kind: text("kind").notNull(),             // DEPOSITO (de uma parceria) | RECARGA (carteira)
  provider: text("provider").default("ASAAS").notNull(),
  providerId: text("provider_id").notNull().unique(),
  status: text("status").default("PENDENTE").notNull(), // PENDENTE | PAGO | VENCIDO | CANCELADO | ESTORNADO
  value: integer("value").notNull(),        // centavos
  invoiceUrl: text("invoice_url"),
  pixPayload: text("pix_payload"),
  pixImage: text("pix_image"),              // QR code em base64 (png)
  dueDate: text("due_date"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("payments_user_idx").on(t.userId, t.createdAt), index("payments_deal_idx").on(t.dealId)]);

// Saques reais via Pix (transferência do Asaas para a chave Pix da pessoa)
export const payouts = pgTable("payouts", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  value: integer("value").notNull(),
  pixKey: text("pix_key").notNull(),
  pixKeyType: text("pix_key_type").notNull(),
  fee: integer("fee").default(0).notNull(),   // tarifa de saque extra na semana (o grátis é 1 por semana)
  provider: text("provider").default("ASAAS").notNull(),
  providerId: text("provider_id").unique(),
  status: text("status").default("PROCESSANDO").notNull(), // PROCESSANDO | CONCLUIDO | FALHOU | CANCELADO
  failReason: text("fail_reason"),
  doneAt: timestamp("done_at", { withTimezone: true }),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("payouts_user_idx").on(t.userId, t.createdAt)]);

// Avisos (webhooks) do Asaas já processados: o mesmo aviso pode chegar 2 vezes, só tratamos 1
export const providerEvents = pgTable("provider_events", {
  id: text("id").primaryKey(),
  event: text("event").notNull(),
  createdAt: createdAt(),
});

// Erros do sistema (servidor e navegador). Fica no banco mesmo sem Sentry; o admin vê em /admin/erros.
export const errorLog = pgTable("error_log", {
  id: id(),
  source: text("source").notNull(),   // "server" | "client"
  message: text("message").notNull(),
  digest: text("digest"),              // código que o Next mostra ao usuário na tela de erro
  path: text("path"),
  stack: text("stack"),
  userId: text("user_id"),
  createdAt: createdAt(),
}, (t) => [index("error_log_created_idx").on(t.createdAt)]);

export const influencerProfiles = pgTable("influencer_profiles", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  handle: text("handle").notNull(),
  bio: text("bio").notNull(),
  niches: text("niches").array().notNull(),        // ["fitness", "moda"]
  platforms: text("platforms").array().notNull(),  // ["INSTAGRAM", "TIKTOK"]
  contentTypes: text("content_types").array().notNull(), // ["Reels", "Stories"]
  followers: integer("followers").notNull(),
  engagementRate: real("engagement_rate").notNull(), // %
  priceFrom: integer("price_from").notNull(),
  tier: tierEnum("tier").notNull(),
  socialLinks: jsonb("social_links").$type<SocialLinks>().default({}).notNull(),
  // público (o que as marcas mais perguntam)
  audienceGender: text("audience_gender"),   // ex: "68% mulheres"
  audienceAge: text("audience_age"),         // ex: "25 a 34 anos"
  audienceTopCity: text("audience_top_city"),// ex: "Joinville/SC (41%)"
  audienceFemalePct: integer("audience_female_pct"),  // % do público feminino (filtro "sexo")
  audienceAges: jsonb("audience_ages").$type<Record<string, number>>().default({}).notNull(), // faixa etária -> %
  // de onde veio o público: MANUAL (digitado), PRINT (lido pela IA de prints do Instagram) ou INSTAGRAM (API oficial)
  audienceSource: text("audience_source"),
  audienceProofUrls: jsonb("audience_proof_urls").$type<string[]>().default([]).notNull(), // prints enviados (o admin confere)
  audienceUpdatedAt: timestamp("audience_updated_at", { withTimezone: true }),
  engagementSource: text("engagement_source"), // MANUAL ou INSTAGRAM (média dos últimos posts pela API)
  profileViews: integer("profile_views").default(0).notNull(),
  rating: real("rating").default(0).notNull(),
  reviewsCount: integer("reviews_count").default(0).notNull(),
  // 🌱 Semente: ainda não tem 3.000 numa rede principal. Participa da comunidade, desafios e afiliados,
  // mas não fecha parceria paga nem aparece na busca das marcas. Recalculado a cada mudança nas redes.
  seed: boolean("seed").default(false).notNull(),
});

export const brandProfiles = pgTable("brand_profiles", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  companyName: text("company_name").notNull(),
  segment: text("segment").notNull(),
  description: text("description").notNull(),
  website: text("website"),
  monthlyBudget: integer("monthly_budget").notNull(), // define o nível da marca
  apiKey: text("api_key").unique(), // chave para a loja online registrar vendas com cupom automaticamente
  tier: tierEnum("tier").notNull(),
  socialLinks: jsonb("social_links").$type<SocialLinks>().default({}).notNull(),
  lookingFor: text("looking_for"), // que tipo de influenciador a marca procura
  profileViews: integer("profile_views").default(0).notNull(),
  rating: real("rating").default(0).notNull(),
  reviewsCount: integer("reviews_count").default(0).notNull(),
});

// Serviço de divulgação que o influenciador vende
// ex.: "Vídeo curto no TikTok, 30 segundos, R$ 250, entrega em 5 dias"
export const offers = pgTable("offers", {
  id: id(),
  influencerId: text("influencer_id").notNull().references(() => influencerProfiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  platform: text("platform").notNull(),
  format: text("format").default("Combo").notNull(),   // Vídeo curto, Post no feed, Stories, Live...
  imageUrl: text("image_url"),                          // foto de capa do serviço (vitrine)
  tags: text("tags").array().default([]).notNull(),
  addons: jsonb("addons").$type<Addon[]>().default([]).notNull(), // extras pagos: "Link na bio 24h +R$ 50"
  deliveryHours: integer("delivery_hours"),             // prazo em horas (quando o serviço é rápido)
  durationSec: integer("duration_sec"),                 // duração do vídeo, em segundos (null = não se aplica)
  deliveryDays: integer("delivery_days").default(7).notNull(), // prazo para publicar
  price: integer("price").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
});

// Redes sociais do influenciador, com seguidores em cada uma.
// A soma dos seguidores define o nível. (V2: verificar pela API oficial de cada rede.)
export const socialAccounts = pgTable("social_accounts", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  handle: text("handle").notNull(),
  url: text("url"),
  followers: integer("followers").default(0).notNull(),
  verified: boolean("verified").default(false).notNull(),
  // conexão oficial (OAuth) com a rede: números vêm da API, não do criador
  providerUserId: text("provider_user_id"),
  accessToken: text("access_token"),       // criptografado (AES-256-GCM)
  refreshToken: text("refresh_token"),     // criptografado
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  syncError: text("sync_error"),
  stats: jsonb("stats").$type<{ posts?: number; likes?: number; views?: number; following?: number }>(),
  // verificação por print (redes sem conexão oficial): o admin confere e aprova
  proofUrl: text("proof_url"),
  proofStatus: text("proof_status"),                  // PENDENTE | APROVADO | RECUSADO
  proofNote: text("proof_note"),
  proofReviewedAt: timestamp("proof_reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("social_user_platform_idx").on(t.userId, t.platform)]);

// Proteção contra "chute" de senha: após 5 erros o e-mail fica bloqueado por 15 minutos
export const loginAttempts = pgTable("login_attempts", {
  email: text("email").primaryKey(),
  failures: integer("failures").default(0).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================
// REDE SOCIAL: publicações, curtidas, comentários e seguidores
// ============================================================
export const posts = pgTable("posts", {
  id: id(),
  authorId: text("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  imageUrl: text("image_url"),
  offerId: text("offer_id"),       // publicação ligada a um serviço (vira "anúncio" clicável)
  campaignId: text("campaign_id"), // ou a uma campanha da marca
  likesCount: integer("likes_count").default(0).notNull(),
  commentsCount: integer("comments_count").default(0).notNull(),
  sharesCount: integer("shares_count").default(0).notNull(),
  createdAt: createdAt(),
}, (t) => [index("posts_created_idx").on(t.createdAt)]);

export const postLikes = pgTable("post_likes", {
  id: id(),
  postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("post_likes_pair_idx").on(t.postId, t.userId)]);

export const postComments = pgTable("post_comments", {
  id: id(),
  postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  createdAt: createdAt(),
}, (t) => [index("post_comments_post_idx").on(t.postId, t.createdAt)]);

export const follows = pgTable("follows", {
  id: id(),
  followerId: text("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  followingId: text("following_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("follows_pair_idx").on(t.followerId, t.followingId)]);

// Favoritos: marca favorita influenciador e vice-versa
export const favorites = pgTable("favorites", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetUserId: text("target_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("favorites_pair_idx").on(t.userId, t.targetUserId)]);

// "Anúncio" da marca: o que ela precisa divulgar
export const campaigns = pgTable("campaigns", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  deliverables: text("deliverables").notNull(),
  imageUrl: text("image_url"),
  tags: text("tags").array().default([]).notNull(),
  niches: text("niches").array().notNull(),
  platforms: text("platforms").array().notNull(),
  budget: integer("budget").notNull(),
  tier: tierEnum("tier").notNull(),
  city: text("city"),
  state: text("state"),
  open: boolean("open").default(true).notNull(),
  summary: text("summary"),   // "Sobre": resumo curto que aparece nos cards (até 200 caracteres)
  productIds: text("product_ids").array().default([]).notNull(), // produtos do catálogo que entram na campanha
  publishAt: timestamp("publish_at", { withTimezone: true }), // agendada: só aparece a partir desta data
  createdAt: createdAt(),
});

export const deals = pgTable("deals", {
  id: id(),
  influencerId: text("influencer_id").notNull().references(() => users.id),
  brandId: text("brand_id").notNull().references(() => users.id),
  campaignId: text("campaign_id").references(() => campaigns.id),
  createdById: text("created_by_id").notNull(),

  // termos atuais da negociação
  title: text("title").notNull(),
  deliverables: text("deliverables").notNull(),
  platform: text("platform").notNull(),
  amount: integer("amount").notNull(),
  deadline: timestamp("deadline", { withTimezone: true }),
  status: dealStatusEnum("status").default("NEGOCIACAO").notNull(),

  // contrato
  contractText: text("contract_text"),
  contractHash: text("contract_hash"), // SHA-256: prova de que o texto não mudou
  influencerSignedAt: timestamp("influencer_signed_at", { withTimezone: true }),
  influencerSignMeta: text("influencer_sign_meta"),
  brandSignedAt: timestamp("brand_signed_at", { withTimezone: true }),
  brandSignMeta: text("brand_sign_meta"),

  // escrow (pagamento retido)
  escrowAmount: integer("escrow_amount").default(0).notNull(),
  feeWaived: boolean("fee_waived").default(false).notNull(), // promoção de lançamento: parceria sem comissão (congelado no contrato)
  paidAt: timestamp("paid_at", { withTimezone: true }),

  // entrega
  deliveryUrl: text("delivery_url"),
  deliveryNotes: text("delivery_notes"),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  deliveryAiCheck: text("delivery_ai_check"),
  autoReleaseAt: timestamp("auto_release_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  disputeReason: text("dispute_reason"),
  // ---- agência: congelado quando o contrato é gerado (mudanças depois não afetam esta parceria)
  agencyId: text("agency_id").references(() => users.id),
  agencyPct: integer("agency_pct").default(0).notNull(),
  // ---- forma de pagamento: DINHEIRO, PERMUTA (produto/serviço da marca) ou MISTO (os dois)
  paymentType: text("payment_type").default("DINHEIRO").notNull(),
  barterDescription: text("barter_description"),          // o que a marca entrega (ex.: "jantar para 2 + sobremesa")
  barterValue: integer("barter_value").default(0).notNull(), // valor declarado da permuta (centavos)
  barterFee: integer("barter_fee").default(0).notNull(),     // taxa da Influ sobre a permuta, cobrada em dinheiro da marca
  barterStatus: text("barter_status"),        // PENDENTE → ENVIADA → RECEBIDA (ou CONTESTADA)
  barterVoucher: text("barter_voucher"),      // código que o influenciador apresenta na loja
  barterProof: text("barter_proof"),          // comprovante informado pela marca (rastreio, nota, foto...)
  barterSentAt: timestamp("barter_sent_at", { withTimezone: true }),
  barterReceivedAt: timestamp("barter_received_at", { withTimezone: true }),
  barterConfirmedBy: text("barter_confirmed_by"), // VOUCHER (marca validou o código) ou INFLUENCER (confirmou no app)
  // ---- aprovação de roteiro (antes de publicar)
  scriptRequired: boolean("script_required").default(false).notNull(),
  scriptStatus: text("script_status"),       // ENVIADO → APROVADO (ou AJUSTES)
  scriptText: text("script_text"),
  scriptFeedback: text("script_feedback"),
  scriptUpdatedAt: timestamp("script_updated_at", { withTimezone: true }),
  // ---- prova de resultado (números da publicação, pedidos 7 dias depois da entrega)
  metricsRequestedAt: timestamp("metrics_requested_at", { withTimezone: true }),
  metricsSubmittedAt: timestamp("metrics_submitted_at", { withTimezone: true }),
  metricsReach: integer("metrics_reach"),
  metricsViews: integer("metrics_views"),
  metricsLikes: integer("metrics_likes"),
  metricsComments: integer("metrics_comments"),
  metricsClicks: integer("metrics_clicks"),
  metricsProofUrl: text("metrics_proof_url"),
  // ---- parceria recorrente (embaixador): renova todo mês até alguém encerrar
  recurring: boolean("recurring").default(false).notNull(),
  cycle: integer("cycle").default(1).notNull(),
  recurringEndedAt: timestamp("recurring_ended_at", { withTimezone: true }),
  // ---- collab em grupo
  collabId: text("collab_id").references(() => collabs.id, { onDelete: "set null" }),
  // ---- vaga de uma campanha distribuída (verba já reservada pela marca; contrato de adesão)
  distributedId: text("distributed_id"),
  // cases de sucesso: só aparece no feed se as DUAS partes autorizarem
  showcaseBrand: boolean("showcase_brand").default(false).notNull(),
  showcaseInfluencer: boolean("showcase_influencer").default(false).notNull(),
  repeatOfId: text("repeat_of_id"), // parceria repetida a partir de outra
  offerId: text("offer_id"),        // serviço contratado (quando veio da vitrine)
  addons: jsonb("addons").$type<Addon[]>().default([]).notNull(),

  // contrato com influenciador menor de idade: o responsável também assina (link por e-mail)
  guardianSignedAt: timestamp("guardian_signed_at", { withTimezone: true }),
  guardianSignMeta: text("guardian_sign_meta"),
  guardianSignToken: text("guardian_sign_token"),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
});

export const messages = pgTable("messages", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  senderId: text("sender_id").references(() => users.id), // null = sistema
  content: text("content").notNull(),
  isSystem: boolean("is_system").default(false).notNull(),
  flagged: boolean("flagged").default(false).notNull(), // tentativa de negociar por fora
  flagReason: text("flag_reason"),
  hiddenContent: text("hidden_content"),
  kind: text("kind").default("TEXT").notNull(), // TEXT | SYSTEM | PROPOSAL (cartão aceitar/recusar)
  meta: jsonb("meta").$type<MessageMeta>(), // texto original (só a moderação vê) quando um contato foi ocultado
  createdAt: createdAt(),
}, (t) => [index("messages_deal_idx").on(t.dealId, t.createdAt)]);

export const transactions = pgTable("transactions", {
  id: id(),
  userId: text("user_id").references(() => users.id),
  dealId: text("deal_id").references(() => deals.id),
  type: txTypeEnum("type").notNull(),
  amount: integer("amount").notNull(), // + entrou / - saiu do saldo
  description: text("description").notNull(),
  createdAt: createdAt(),
});

export const reviews = pgTable("reviews", {
  id: id(),
  dealId: text("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id),
  targetId: text("target_id").notNull().references(() => users.id),
  rating: integer("rating").notNull(), // 1 a 5 (média dos critérios)
  criteria: jsonb("criteria").$type<Record<string, number>>().default({}).notNull(), // nota por critério
  comment: text("comment").notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("reviews_deal_author_idx").on(t.dealId, t.authorId)]);

// Portfólio: trabalhos anteriores (do influenciador) ou cases (da marca)
export const portfolioItems = pgTable("portfolio_items", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  partner: text("partner"),   // marca (ou influenciador) com quem foi feito
  url: text("url"),
  imageUrl: text("image_url"),
  platform: text("platform"),
  results: text("results"),   // ex: "38 mil views, 1.200 cliques no link"
  createdAt: createdAt(),
});

// Imagens enviadas (fotos, capas, portfólio). Ficam no próprio banco para
// funcionar igual no seu PC e no Docker, sem configurar armazenamento extra.
export const media = pgTable("media", {
  id: id(),
  ownerId: text("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

// Destaque pago: o perfil (ou campanha) aparece no topo do feed por X dias
export const boosts = pgTable("boosts", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: boostKindEnum("kind").notNull(),
  campaignId: text("campaign_id").references(() => campaigns.id, { onDelete: "cascade" }),
  tier: tierEnum("tier").notNull(),
  days: integer("days").notNull(),
  amount: integer("amount").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  impressions: integer("impressions").default(0).notNull(), // vezes que apareceu no topo
  clicks: integer("clicks").default(0).notNull(),           // vezes que alguém abriu a partir do destaque
  createdAt: createdAt(),
}, (t) => [index("boosts_active_idx").on(t.kind, t.endsAt)]);

// ---------- relações (permitem buscar dados "aninhados") ----------

// ============================================================
// NOTIFICAÇÕES, E-MAILS E REDEFINIÇÃO DE SENHA
// ============================================================

// Avisos que aparecem no sino do app (nova proposta, pagamento retido...)
export const notifications = pgTable("notifications", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),            // ex.: PROPOSTA, MENSAGEM, PAGAMENTO, CURTIDA
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link"),                      // para onde o clique leva
  dealId: text("deal_id").references(() => deals.id, { onDelete: "cascade" }),
  count: integer("count").default(1).notNull(), // agrupa várias mensagens seguidas num aviso só
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]);

// Caixa de saída: todo e-mail fica registrado aqui (enviado de verdade ou simulado)
export const emailOutbox = pgTable("email_outbox", {
  id: id(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  to: text("to").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull(),        // ENVIADO | SIMULADO | FALHOU
  error: text("error"),
  createdAt: createdAt(),
}, (t) => [index("email_outbox_created_idx").on(t.createdAt)]);

// "Esqueci minha senha": guardamos só o HASH do código, nunca o código em si
export const passwordResets = pgTable("password_resets", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("password_resets_token_idx").on(t.tokenHash)]);


// ============================================================
// AGÊNCIAS: gerenciam vários influenciadores ("gerenciado por")
// ============================================================
export const agencyProfiles = pgTable("agency_profiles", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  agencyName: text("agency_name").notNull(),
  description: text("description").notNull().default(""),
  website: text("website"),
  // código que a agência compartilha; o influenciador digita para entrar no time
  inviteCode: text("invite_code").notNull().unique(),
  createdAt: createdAt(),
});

export const agencyMemberStatusEnum = pgEnum("agency_member_status", ["PENDENTE", "ATIVO", "ENCERRADO"]);

export const agencyMembers = pgTable("agency_members", {
  id: id(),
  agencyId: text("agency_id").notNull().references(() => users.id, { onDelete: "cascade" }),     // usuário da agência
  influencerId: text("influencer_id").notNull().references(() => users.id, { onDelete: "cascade" }), // usuário influenciador
  status: agencyMemberStatusEnum("status").default("PENDENTE").notNull(),
  invitedBy: text("invited_by").notNull(), // AGENCIA (convite por e-mail) ou INFLUENCER (usou o código)
  // permissões que SÓ o influenciador liga/desliga
  canNegotiate: boolean("can_negotiate").default(false).notNull(), // conversar, propor valores, gerar contrato
  canSign: boolean("can_sign").default(false).notNull(),           // assinar o contrato em nome dele
  // divisão: % do valor de cada parceria que vai para a agência (vale só com o "sim" dos dois)
  splitPct: integer("split_pct"),            // combinado (null = sem divisão)
  proposedPct: integer("proposed_pct"),      // proposta em aberto
  proposedBy: text("proposed_by"),           // AGENCIA ou INFLUENCER
  splitAgreedAt: timestamp("split_agreed_at", { withTimezone: true }),
  createdAt: createdAt(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  endedAt: timestamp("ended_at", { withTimezone: true }),
}, (t) => [
  index("agency_members_agency_idx").on(t.agencyId),
  // garantia no próprio banco: um influenciador só pode estar em UMA agência por vez
  uniqueIndex("agency_members_one_active_idx").on(t.influencerId).where(sql`status <> 'ENCERRADO'`),
]);


// ============================================================
// CUPONS RASTREÁVEIS: cada influenciador tem o seu (ex.: LARI10) → a marca vê quanto vendeu
// ============================================================
export const coupons = pgTable("coupons", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  influencerId: text("influencer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "set null" }),
  affiliateProgramId: text("affiliate_program_id"),   // cupom de afiliado (sem parceria)
  code: text("code").notNull(),
  benefit: text("benefit").notNull(), // "10% de desconto", "sobremesa grátis"...
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("coupons_brand_code_idx").on(t.brandId, t.code)]);

export const couponUses = pgTable("coupon_uses", {
  id: id(),
  couponId: text("coupon_id").notNull().references(() => coupons.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),     // valor da venda (centavos)
  source: text("source").notNull(),        // MANUAL (marca registrou) ou API (loja online)
  note: text("note"),
  commission: integer("commission").default(0).notNull(), // afiliado: comissão devida ao criador (centavos)
  commissionPaidAt: timestamp("commission_paid_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("coupon_uses_coupon_idx").on(t.couponId)]);

// ============================================================
// DESAFIOS ABERTOS: a marca lança, qualquer criador (inclusive Semente 🌱) participa postando.
// Sem contrato e sem pagamento; prêmio opcional (cupom, produto, repost) para os destaques.
// ============================================================
export const challenges = pgTable("challenges", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  rules: text("rules").notNull(),                 // o que postar, hashtag, marcação
  prize: text("prize"),                           // opcional
  platforms: text("platforms").array().default([]).notNull(),
  imageUrl: text("image_url"),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  open: boolean("open").default(true).notNull(),
  createdAt: createdAt(),
}, (t) => [index("challenges_open_idx").on(t.open, t.endsAt)]);

export const challengeEntries = pgTable("challenge_entries", {
  id: id(),
  challengeId: text("challenge_id").notNull().references(() => challenges.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  note: text("note"),
  status: text("status").default("ENVIADO").notNull(),   // ENVIADO | DESTAQUE | RECUSADO
  createdAt: createdAt(),
}, (t) => [uniqueIndex("challenge_entry_user_idx").on(t.challengeId, t.userId), index("challenge_entries_user_idx").on(t.userId, t.createdAt)]);
export type Challenge = typeof challenges.$inferSelect;

// ============================================================
// AFILIADOS: a marca abre um programa com comissão por venda; o criador pega o próprio cupom.
// Só ganha quando vende (cupom rastreável). A marca paga as comissões pela carteira.
// ============================================================
export const affiliatePrograms = pgTable("affiliate_programs", {
  id: id(),
  brandId: text("brand_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  benefit: text("benefit").notNull(),              // o que o cliente ganha: "10% de desconto"
  commissionPercent: integer("commission_percent").notNull(), // % da venda para o criador
  description: text("description"),
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
});
export type AffiliateProgram = typeof affiliatePrograms.$inferSelect;

// ============================================================
// COLLAB EM GRUPO: uma ação com várias vagas; cada participante tem o próprio contrato
// ============================================================
export const collabs = pgTable("collabs", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  deliverables: text("deliverables").notNull(),
  platform: text("platform").notNull(),
  amountPerSlot: integer("amount_per_slot").notNull(),
  slots: integer("slots").notNull(),
  tier: tierEnum("tier").notNull(),
  eventDate: timestamp("event_date", { withTimezone: true }), // dia da ação (ex.: inauguração)
  city: text("city"),
  state: text("state"),
  open: boolean("open").default(true).notNull(),
  createdAt: createdAt(),
});

export const collabMessages = pgTable("collab_messages", {
  id: id(),
  collabId: text("collab_id").notNull().references(() => collabs.id, { onDelete: "cascade" }),
  senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  createdAt: createdAt(),
}, (t) => [index("collab_messages_idx").on(t.collabId, t.createdAt)]);

export const agencyProfilesRelations = relations(agencyProfiles, ({ one }) => ({
  user: one(users, { fields: [agencyProfiles.userId], references: [users.id] }),
}));
export const agencyMembersRelations = relations(agencyMembers, ({ one }) => ({
  agency: one(users, { fields: [agencyMembers.agencyId], references: [users.id], relationName: "agency" }),
  influencer: one(users, { fields: [agencyMembers.influencerId], references: [users.id], relationName: "managed" }),
}));
export const usersRelations = relations(users, ({ one, many }) => ({
  influencer: one(influencerProfiles, { fields: [users.id], references: [influencerProfiles.userId] }),
  brand: one(brandProfiles, { fields: [users.id], references: [brandProfiles.userId] }),
  agency: one(agencyProfiles, { fields: [users.id], references: [agencyProfiles.userId] }),
  portfolio: many(portfolioItems),
  socialAccounts: many(socialAccounts),
  boosts: many(boosts),
}));
export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  comments: many(postComments),
}));
export const postCommentsRelations = relations(postComments, ({ one }) => ({
  post: one(posts, { fields: [postComments.postId], references: [posts.id] }),
  user: one(users, { fields: [postComments.userId], references: [users.id] }),
}));
export const socialAccountsRelations = relations(socialAccounts, ({ one }) => ({
  user: one(users, { fields: [socialAccounts.userId], references: [users.id] }),
}));
export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, { fields: [favorites.userId], references: [users.id] }),
  target: one(users, { fields: [favorites.targetUserId], references: [users.id] }),
}));
export const portfolioRelations = relations(portfolioItems, ({ one }) => ({
  user: one(users, { fields: [portfolioItems.userId], references: [users.id] }),
}));
export const boostsRelations = relations(boosts, ({ one }) => ({
  user: one(users, { fields: [boosts.userId], references: [users.id] }),
  campaign: one(campaigns, { fields: [boosts.campaignId], references: [campaigns.id] }),
}));
export const influencerRelations = relations(influencerProfiles, ({ one, many }) => ({
  user: one(users, { fields: [influencerProfiles.userId], references: [users.id] }),
  offers: many(offers),
}));
export const brandRelations = relations(brandProfiles, ({ one, many }) => ({
  user: one(users, { fields: [brandProfiles.userId], references: [users.id] }),
  campaigns: many(campaigns),
}));
export const offersRelations = relations(offers, ({ one }) => ({
  influencer: one(influencerProfiles, { fields: [offers.influencerId], references: [influencerProfiles.id] }),
}));
export const campaignsRelations = relations(campaigns, ({ one, many }) => ({
  brand: one(brandProfiles, { fields: [campaigns.brandId], references: [brandProfiles.id] }),
  deals: many(deals),
}));
export const dealsRelations = relations(deals, ({ one, many }) => ({
  influencer: one(users, { fields: [deals.influencerId], references: [users.id], relationName: "dealInfluencer" }),
  brand: one(users, { fields: [deals.brandId], references: [users.id], relationName: "dealBrand" }),
  campaign: one(campaigns, { fields: [deals.campaignId], references: [campaigns.id] }),
  collab: one(collabs, { fields: [deals.collabId], references: [collabs.id] }),
  messages: many(messages),
  reviews: many(reviews),
}));
export const collabsRelations = relations(collabs, ({ one, many }) => ({
  brand: one(users, { fields: [collabs.brandId], references: [users.id] }),
  deals: many(deals),
}));
export const couponsRelations = relations(coupons, ({ many }) => ({ uses: many(couponUses) }));
export const couponUsesRelations = relations(couponUses, ({ one }) => ({ coupon: one(coupons, { fields: [couponUses.couponId], references: [coupons.id] }) }));
export const messagesRelations = relations(messages, ({ one }) => ({
  deal: one(deals, { fields: [messages.dealId], references: [deals.id] }),
  sender: one(users, { fields: [messages.senderId], references: [users.id] }),
}));
export const reviewsRelations = relations(reviews, ({ one }) => ({
  deal: one(deals, { fields: [reviews.dealId], references: [deals.id] }),
  author: one(users, { fields: [reviews.authorId], references: [users.id] }),
}));

export type User = typeof users.$inferSelect;
export type InfluencerProfile = typeof influencerProfiles.$inferSelect;
export type BrandProfile = typeof brandProfiles.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Deal = typeof deals.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Offer = typeof offers.$inferSelect;
export type SocialAccount = typeof socialAccounts.$inferSelect;
export type Boost = typeof boosts.$inferSelect;
export type PortfolioItem = typeof portfolioItems.$inferSelect;
export type AgencyProfile = typeof agencyProfiles.$inferSelect;
export type AgencyMember = typeof agencyMembers.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type Collab = typeof collabs.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Tier = (typeof tierEnum.enumValues)[number];
export type DealStatus = (typeof dealStatusEnum.enumValues)[number];

// Freio contra abuso (muitas tentativas em pouco tempo): cadastro, login, chat, API de cupons...
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),            // ex.: "signup:ip:1.2.3.4"
  count: integer("count").default(0).notNull(),
  windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
});

// Histórico de tudo que a equipe fez com uma conta (quem, o quê, por quê)
export const adminActions = pgTable("admin_actions", {
  id: id(),
  adminId: text("admin_id").notNull().references(() => users.id),
  userId: text("user_id").notNull().references(() => users.id),
  action: text("action").notNull(),   // ADVERTENCIA | ZERAR_ADVERTENCIAS | SUSPENSAO | BANIMENTO | REATIVACAO | EXCLUSAO
  reason: text("reason").notNull(),
  until: timestamp("until", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("admin_actions_user_idx").on(t.userId, t.createdAt)]);

// HYPE DA COMUNIDADE: cada conta dá até 3 hypes por semana em criadores ou marcas que admira.
// Vale 7 dias. Quem junta mais hypes aparece na faixa "Em alta pela comunidade" (separada do destaque pago).
export const hypes = pgTable("hypes", {
  id: id(),
  fromUserId: text("from_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetUserId: text("target_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [index("hypes_target_idx").on(t.targetUserId, t.createdAt), index("hypes_from_idx").on(t.fromUserId, t.createdAt)]);

// CONVERSA ENTRE CRIADORES: só abre quando o convidado aceita o convite de collab.
// Mesmo filtro anti-contato-externo do chat das parcerias. Menores de idade ficam de fora.
export const peerThreads = pgTable("peer_threads", {
  id: id(),
  fromUserId: text("from_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  toUserId: text("to_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  topic: text("topic").notNull(),                       // ideia do collab
  status: text("status").default("PENDENTE").notNull(), // PENDENTE | ACEITO | RECUSADO | ENCERRADO
  createdAt: createdAt(),
}, (t) => [index("peer_threads_to_idx").on(t.toUserId, t.status), index("peer_threads_from_idx").on(t.fromUserId, t.createdAt)]);

export const peerMessages = pgTable("peer_messages", {
  id: id(),
  threadId: text("thread_id").notNull().references(() => peerThreads.id, { onDelete: "cascade" }),
  senderId: text("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  flagged: boolean("flagged").default(false).notNull(),
  createdAt: createdAt(),
}, (t) => [index("peer_messages_idx").on(t.threadId, t.createdAt)]);

// CATÁLOGO DE PRODUTOS DA MARCA (opcional): cadastra uma vez e escolhe nas campanhas e permutas.
// De propósito NÃO é loja: sem estoque, variações ou checkout. Só o que ajuda a divulgar.
export const brandProducts = pgTable("brand_products", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),       // uma frase
  price: integer("price"),                // centavos (preço de venda; vira o valor sugerido da permuta)
  url: text("url"),                       // página do produto na loja da marca
  imageUrl: text("image_url"),
  active: boolean("active").default(true).notNull(),
  createdAt: createdAt(),
}, (t) => [index("brand_products_brand_idx").on(t.brandId)]);
export type BrandProduct = typeof brandProducts.$inferSelect;

// CAMPANHA DISTRIBUÍDA: a marca (normalmente grande) reserva UMA verba e a divide em N vagas
// para muitos micro e pequenos criadores, inclusive de níveis que ela não veria na busca.
// A marca assina um termo de adesão uma vez; cada criador que entra assina o mesmo termo
// e a vaga já começa paga (sai da verba reservada). Encerrou: o que sobrou volta para a carteira.
export const distributedCampaigns = pgTable("distributed_campaigns", {
  id: id(),
  brandId: text("brand_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  summary: text("summary"),
  description: text("description").notNull(),
  deliverables: text("deliverables").notNull(),
  platforms: text("platforms").array().notNull(),
  niches: text("niches").array().default([]).notNull(),
  productIds: text("product_ids").array().default([]).notNull(),
  imageUrl: text("image_url"),
  amountPerSlot: integer("amount_per_slot").notNull(),   // centavos por criador
  slots: integer("slots").notNull(),
  targetTiers: text("target_tiers").array().notNull(),   // níveis de criador que podem entrar
  state: text("state"),                                  // null = todo o Brasil
  city: text("city"),
  approval: text("approval").default("AUTO").notNull(),  // AUTO (quem se encaixa entra) | MANUAL (a marca escolhe)
  deadlineDays: integer("deadline_days").default(10).notNull(), // prazo para publicar depois de entrar
  funded: integer("funded").notNull(),                   // verba reservada (slots × valor)
  refunded: integer("refunded").default(0).notNull(),    // devolvido à marca no encerramento
  contractText: text("contract_text").notNull(),         // termo de adesão (modelo)
  contractHash: text("contract_hash").notNull(),
  brandSignedAt: timestamp("brand_signed_at", { withTimezone: true }).notNull(),
  brandSignMeta: text("brand_sign_meta"),
  open: boolean("open").default(true).notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const distributedApplications = pgTable("distributed_applications", {
  id: id(),
  distributedId: text("distributed_id").notNull().references(() => distributedCampaigns.id, { onDelete: "cascade" }),
  influencerId: text("influencer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  message: text("message"),
  status: text("status").default("PENDENTE").notNull(), // PENDENTE | APROVADA | RECUSADA
  dealId: text("deal_id"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("distributed_app_pair_idx").on(t.distributedId, t.influencerId)]);
export type DistributedCampaign = typeof distributedCampaigns.$inferSelect;

// LISTA DE ESPERA (pré-lançamento): pré-cadastro de criadores e marcas.
// No dia do lançamento, o admin aprova e clica em "Ativar contas": cada aprovado vira
// uma conta de verdade (perfil já preenchido) e recebe um e-mail para definir a senha.
export const waitlist = pgTable("waitlist", {
  id: id(),
  kind: text("kind").notNull(),                       // INFLUENCER | BRAND
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  city: text("city").notNull(),
  state: text("state").notNull(),
  // criador
  birthDate: text("birth_date"),
  guardian: jsonb("guardian").$type<{ name: string; email: string; taxId: string; relation: string } | null>(),
  handle: text("handle"),
  socials: jsonb("socials").$type<{ platform: string; handle: string; followers: number }[]>().default([]).notNull(),
  followers: integer("followers").default(0).notNull(),  // soma declarada
  niches: text("niches").array().default([]).notNull(),
  contentTypes: text("content_types").array().default([]).notNull(),
  priceFrom: integer("price_from"),                       // centavos
  acceptsBarter: boolean("accepts_barter").default(false).notNull(),
  inPerson: boolean("in_person").default(false).notNull(),
  bio: text("bio"),
  // marca
  companyName: text("company_name"),
  segment: text("segment"),
  monthlyBudget: integer("monthly_budget"),               // centavos
  website: text("website"),
  lookingFor: text("looking_for"),
  campaignIdea: text("campaign_idea"),
  // consentimento (LGPD) e confirmação de e-mail
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  consentMeta: text("consent_meta"),
  whatsappOptIn: boolean("whatsapp_opt_in").default(false).notNull(),
  confirmTokenHash: text("confirm_token_hash"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  // indicação ("indique e suba na fila")
  refCode: text("ref_code").notNull().unique(),
  referredBy: text("referred_by"),                        // refCode de quem indicou
  // curadoria e ativação
  status: text("status").default("PENDENTE").notNull(),  // PENDENTE | APROVADO | RECUSADO | ATIVADO
  adminNote: text("admin_note"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  userId: text("user_id"),                                // conta criada na ativação
  activatedAt: timestamp("activated_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("waitlist_status_idx").on(t.kind, t.status), index("waitlist_ref_idx").on(t.referredBy)]);
export type WaitlistEntry = typeof waitlist.$inferSelect;
