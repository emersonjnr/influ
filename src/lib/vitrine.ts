// Consultas da vitrine (o "cardápio"): serviços, influenciadores, marcas e campanhas
// sempre respeitando o nível de quem está olhando.
import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, offers, influencerProfiles, users, brandProfiles, campaigns, socialAccounts, deals } from "@/db";
import type { Tier } from "@/db/schema";
import { visibleTiers } from "./constants";
import { activeBoosts, recordImpressions } from "./boosts";
import { visibleUser, liveCampaign } from "./visible";

/** Serviços à venda (vitrine de produtos). Destacados primeiro, depois por nota. */
export async function listServices(viewerTier: Tier | null, opts: { limit?: number; platform?: string; maxPrice?: number; niche?: string; q?: string; sort?: string; perUser?: number } = {}) {
  const where = [eq(offers.active, true), visibleUser(), eq(influencerProfiles.seed, false)];
  if (viewerTier) where.push(inArray(influencerProfiles.tier, visibleTiers(viewerTier)));
  if (opts.platform) where.push(eq(offers.platform, opts.platform));
  if (opts.maxPrice) where.push(sql`${offers.price} <= ${opts.maxPrice * 100}`);
  if (opts.niche) where.push(sql`(${opts.niche} = any(${influencerProfiles.niches}) or ${opts.niche} = any(${offers.tags}))`);
  if (opts.q) where.push(sql`(${offers.title} ilike ${"%" + opts.q + "%"} or ${offers.description} ilike ${"%" + opts.q + "%"} or ${users.name} ilike ${"%" + opts.q + "%"})`);
  const rows = await db.select({ o: offers, p: influencerProfiles, u: users })
    .from(offers).innerJoin(influencerProfiles, eq(influencerProfiles.id, offers.influencerId))
    .innerJoin(users, eq(users.id, influencerProfiles.userId))
    .where(and(...where)).limit(300);
  const boosted = await activeBoosts("PERFIL");
  const list = rows.map(({ o, p, u }) => ({
    ...o, userId: u.id, name: u.name, avatarUrl: u.avatarUrl, coverUrl: u.coverUrl, city: u.city, state: u.state,
    handle: p.handle, tier: p.tier, rating: p.rating, reviewsCount: p.reviewsCount, boosted: boosted.has(u.id),
  }));
  const sorters: Record<string, (a: typeof list[0], b: typeof list[0]) => number> = {
    relevancia: (a, b) => Number(b.boosted) - Number(a.boosted) || b.rating * Math.min(1, b.reviewsCount / 3) - a.rating * Math.min(1, a.reviewsCount / 3) || +b.createdAt - +a.createdAt,
    preco: (a, b) => a.price - b.price,
    recentes: (a, b) => +b.createdAt - +a.createdAt,
    nota: (a, b) => b.rating - a.rating,
  };
  const sorted = list.sort(sorters[opts.sort ?? "relevancia"] ?? sorters.relevancia);
  // vitrine variada: no máximo N serviços por influenciador (como várias lojas num carrossel do iFood)
  const perUser = opts.perUser;
  const seen = new Map<string, number>();
  const varied = perUser ? sorted.filter((x) => { const n = (seen.get(x.userId) ?? 0) + 1; seen.set(x.userId, n); return n <= perUser; }) : sorted;
  return varied.slice(0, opts.limit ?? 300);
}
export type ServiceItem = Awaited<ReturnType<typeof listServices>>[number];

/** Seguidores por rede de vários usuários de uma vez */
export async function networksOf(userIds: string[]) {
  if (!userIds.length) return new Map<string, { platform: string; followers: number }[]>();
  const rows = await db.select().from(socialAccounts).where(inArray(socialAccounts.userId, userIds));
  const m = new Map<string, { platform: string; followers: number }[]>();
  for (const r of rows) m.set(r.userId, [...(m.get(r.userId) ?? []), { platform: r.platform, followers: r.followers }].sort((a, b) => b.followers - a.followers));
  return m;
}

/** Quantas parcerias concluídas cada usuário tem (selo "Mais contratado") */
export async function completedCounts(userIds: string[], side: "influencer" | "brand") {
  if (!userIds.length) return new Map<string, number>();
  const col = side === "influencer" ? deals.influencerId : deals.brandId;
  const rows = await db.select({ id: col, n: sql<number>`count(*)::int` }).from(deals)
    .where(and(inArray(col, userIds), eq(deals.status, "CONCLUIDA"))).groupBy(col);
  return new Map(rows.map((r) => [r.id, r.n]));
}

/** Marcas visíveis, com quantas campanhas abertas têm */
export async function listBrands(viewerTier: Tier | null, opts: { limit?: number; q?: string; segment?: string } = {}) {
  const where = [visibleUser()];
  if (viewerTier) where.push(inArray(brandProfiles.tier, visibleTiers(viewerTier)));
  if (opts.segment) where.push(eq(brandProfiles.segment, opts.segment));
  if (opts.q) where.push(sql`(${brandProfiles.companyName} ilike ${"%" + opts.q + "%"} or ${brandProfiles.description} ilike ${"%" + opts.q + "%"})`);
  const rows = await db.select({
    b: brandProfiles, u: users,
    open: sql<number>`(select count(*)::int from ${campaigns} where ${campaigns.brandId} = ${brandProfiles.id} and ${liveCampaign()})`,
    topBudget: sql<number>`(select coalesce(max(${campaigns.budget}),0)::int from ${campaigns} where ${campaigns.brandId} = ${brandProfiles.id} and ${liveCampaign()})`,
  }).from(brandProfiles).innerJoin(users, eq(users.id, brandProfiles.userId))
    .where(where.length ? and(...where) : undefined).orderBy(desc(brandProfiles.rating)).limit(opts.limit ?? 200);
  const boosted = await activeBoosts("PERFIL");
  return rows.map(({ b, u, open, topBudget }) => ({
    ...b, userId: u.id, avatarUrl: u.avatarUrl, coverUrl: u.coverUrl, city: u.city, state: u.state, openCampaigns: open, topBudget,
    boosted: boosted.has(u.id), boostId: boosted.get(u.id) ?? null,
  })).sort((a, b) => Number(b.boosted) - Number(a.boosted) || b.openCampaigns - a.openCampaigns);
}
export type BrandItem = Awaited<ReturnType<typeof listBrands>>[number];

/** Campanhas abertas como "banners" da vitrine */
export async function listCampaignBanners(viewerTier: Tier | null, limit = 10) {
  const where = [liveCampaign(), visibleUser()];
  if (viewerTier) where.push(inArray(campaigns.tier, visibleTiers(viewerTier)));
  const rows = await db.select({ c: campaigns, b: brandProfiles, u: users }).from(campaigns)
    .innerJoin(brandProfiles, eq(brandProfiles.id, campaigns.brandId)).innerJoin(users, eq(users.id, brandProfiles.userId))
    .where(and(...where)).orderBy(desc(campaigns.createdAt)).limit(60);
  const boosted = await activeBoosts("CAMPANHA");
  return rows.map(({ c, b, u }) => ({ ...c, company: b.companyName, brandUserId: u.id, brandAvatar: u.avatarUrl, boostId: boosted.get(c.id) ?? null }))
    .sort((a, b) => Number(!!b.boostId) - Number(!!a.boostId)).slice(0, limit);
}
export type CampaignItem = Awaited<ReturnType<typeof listCampaignBanners>>[number];


/** Conta uma "aparição" para cada item em destaque exibido na vitrine */
export async function trackShown(items: { boostId?: string | null }[]) {
  await recordImpressions(items.map((x) => x.boostId).filter(Boolean) as string[]);
}

/**
 * "Perto de você": campanhas e marcas da mesma cidade primeiro, depois do mesmo estado.
 * Para quem está começando (Bronze/Prata), o comércio local é o melhor primeiro cliente:
 * a padaria do bairro quer justamente quem fala com o bairro.
 */
export async function listNearby(viewerTier: Tier, city: string | null, state: string | null, limit = 12) {
  if (!state) return { campaigns: [], brands: [], scope: null as null | "cidade" | "estado" };
  const tiers = visibleTiers(viewerTier);
  const sameCity = (c: string | null) => !!city && !!c && c.localeCompare(city, "pt-BR", { sensitivity: "base" }) === 0;
  const camps = await db.select({ c: campaigns, b: brandProfiles, u: users }).from(campaigns)
    .innerJoin(brandProfiles, eq(brandProfiles.id, campaigns.brandId)).innerJoin(users, eq(users.id, brandProfiles.userId))
    .where(and(liveCampaign(), inArray(campaigns.tier, tiers), visibleUser(),
      sql`coalesce(${campaigns.state}, ${users.state}) = ${state}`))
    .orderBy(desc(campaigns.createdAt)).limit(60);
  const campaignsNear = camps
    .map(({ c, b, u }) => ({ ...c, company: b.companyName, brandUserId: u.id, brandAvatar: u.avatarUrl, boostId: null as string | null, near: sameCity(c.city ?? u.city) ? 2 : 1, where: c.city ?? u.city }))
    .sort((a, b) => b.near - a.near).slice(0, limit);
  const brandRows = await db.select({ b: brandProfiles, u: users,
    open: sql<number>`(select count(*)::int from ${campaigns} where ${campaigns.brandId} = ${brandProfiles.id} and ${liveCampaign()})`,
    topBudget: sql<number>`(select coalesce(max(${campaigns.budget}),0)::int from ${campaigns} where ${campaigns.brandId} = ${brandProfiles.id} and ${liveCampaign()})`,
  }).from(brandProfiles).innerJoin(users, eq(users.id, brandProfiles.userId))
    .where(and(inArray(brandProfiles.tier, tiers), eq(users.state, state), visibleUser())).orderBy(desc(brandProfiles.rating)).limit(60);
  const brandsNear = brandRows
    .map(({ b, u, open, topBudget }) => ({ ...b, userId: u.id, avatarUrl: u.avatarUrl, coverUrl: u.coverUrl, city: u.city, state: u.state, openCampaigns: open, topBudget, boosted: false, boostId: null, near: sameCity(u.city) ? 2 : 1 }))
    .sort((a, b) => b.near - a.near || b.openCampaigns - a.openCampaigns).slice(0, limit);
  const anyCity = campaignsNear.some((c) => c.near === 2) || brandsNear.some((b) => b.near === 2);
  return { campaigns: campaignsNear, brands: brandsNear, scope: anyCity ? "cidade" as const : "estado" as const };
}
