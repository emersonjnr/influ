// ============================================================
// INFLU — modelo de dados (Drizzle ORM + PostgreSQL)
// Cada pgTable vira uma tabela no banco.
// Depois de mudar este arquivo, rode: npm run db:push
// Valores em dinheiro são sempre guardados em CENTAVOS (inteiros),
// para evitar erros de arredondamento.
// ============================================================
import {
  pgTable, pgEnum, text, integer, real, boolean, timestamp, index, uniqueIndex, jsonb, customType,
} from "drizzle-orm/pg-core";

// tipo binário do Postgres (bytea) para guardar imagens dentro do próprio banco
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
import { relations } from "drizzle-orm";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const roleEnum = pgEnum("role", ["INFLUENCER", "BRAND", "ADMIN"]);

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
]);

// O que está sendo destacado: o perfil do usuário ou uma campanha específica
export const boostKindEnum = pgEnum("boost_kind", ["PERFIL", "CAMPANHA"]);

export type Addon = { name: string; price: number }; // price em centavos
export type MessageMeta = { amount?: number; title?: string; state?: "aberta" | "aceita" | "recusada" | "substituida"; by?: string };
export type SocialLinks = Partial<Record<"INSTAGRAM" | "TIKTOK" | "YOUTUBE" | "KWAI" | "X" | "TWITCH" | "SITE", string>>;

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
  createdAt: createdAt(),
});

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
  profileViews: integer("profile_views").default(0).notNull(),
  rating: real("rating").default(0).notNull(),
  reviewsCount: integer("reviews_count").default(0).notNull(),
});

export const brandProfiles = pgTable("brand_profiles", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  companyName: text("company_name").notNull(),
  segment: text("segment").notNull(),
  description: text("description").notNull(),
  website: text("website"),
  monthlyBudget: integer("monthly_budget").notNull(), // define o nível da marca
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
  paidAt: timestamp("paid_at", { withTimezone: true }),

  // entrega
  deliveryUrl: text("delivery_url"),
  deliveryNotes: text("delivery_notes"),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  deliveryAiCheck: text("delivery_ai_check"),
  autoReleaseAt: timestamp("auto_release_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  disputeReason: text("dispute_reason"),
  // cases de sucesso: só aparece no feed se as DUAS partes autorizarem
  showcaseBrand: boolean("showcase_brand").default(false).notNull(),
  showcaseInfluencer: boolean("showcase_influencer").default(false).notNull(),
  repeatOfId: text("repeat_of_id"), // parceria repetida a partir de outra
  offerId: text("offer_id"),        // serviço contratado (quando veio da vitrine)
  addons: jsonb("addons").$type<Addon[]>().default([]).notNull(),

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
export const usersRelations = relations(users, ({ one, many }) => ({
  influencer: one(influencerProfiles, { fields: [users.id], references: [influencerProfiles.userId] }),
  brand: one(brandProfiles, { fields: [users.id], references: [brandProfiles.userId] }),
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
  messages: many(messages),
  reviews: many(reviews),
}));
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
export type Tier = (typeof tierEnum.enumValues)[number];
export type DealStatus = (typeof dealStatusEnum.enumValues)[number];
