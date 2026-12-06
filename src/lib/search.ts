// Consultas do "feed" (o cardápio do nosso iFood): influenciadores e campanhas.
import "server-only";
import { and, arrayOverlaps, desc, eq, gte, ilike, inArray, lte, or, type SQL } from "drizzle-orm";
import { db, influencerProfiles, users, campaigns, brandProfiles, favorites } from "@/db";
import type { Tier } from "@/db/schema";
import { visibleTiers } from "./constants";
import { matchScore, type MatchTarget } from "./match";
import { visibleUser, liveCampaign } from "./visible";
import { activeBoosts, applyBoosts, recordImpressions } from "./boosts";

export type Filters = {
  niches?: string[]; platforms?: string[]; state?: string; city?: string; tiers?: Tier[];
  maxPrice?: number; minRating?: number; keywords?: string[];
  gender?: "F" | "M";   // público majoritariamente feminino / masculino
  age?: string;         // faixa etária predominante do público, ex. "25-34"
};

/** Influenciadores que a marca (com nível `viewerTier`) pode ver, ordenados por compatibilidade */
export async function searchInfluencers(f: Filters, viewerTier: Tier | null, target: MatchTarget, sort: string) {
  const allowed = viewerTier ? visibleTiers(viewerTier) : undefined;
  const tiers = f.tiers?.length ? f.tiers.filter((t) => !allowed || allowed.includes(t)) : allowed;
  const where: SQL[] = [visibleUser(), eq(influencerProfiles.seed, false)]; // 🌱 Sementes não aparecem na busca das marcas
  if (tiers) where.push(inArray(influencerProfiles.tier, tiers.length ? tiers : ["__nenhum__" as Tier]));
  if (f.niches?.length) where.push(arrayOverlaps(influencerProfiles.niches, f.niches));
  if (f.platforms?.length) where.push(arrayOverlaps(influencerProfiles.platforms, f.platforms));
  if (f.state) where.push(eq(users.state, f.state));
  if (f.city) where.push(ilike(users.city, f.city));
  if (f.maxPrice) where.push(lte(influencerProfiles.priceFrom, f.maxPrice * 100));
  if (f.minRating) where.push(gte(influencerProfiles.rating, f.minRating));
  for (const k of f.keywords ?? []) {
    where.push(or(ilike(influencerProfiles.bio, `%${k}%`), ilike(users.name, `%${k}%`), ilike(influencerProfiles.handle, `%${k}%`))!);
  }
  const rows = await db.select({ p: influencerProfiles, u: users })
    .from(influencerProfiles).innerJoin(users, eq(users.id, influencerProfiles.userId))
    .where(where.length ? and(...where) : undefined).limit(200);

  const filtered = rows.filter(({ p }) => {
    if (f.gender === "F" && !((p.audienceFemalePct ?? 0) >= 55)) return false;
    if (f.gender === "M" && !((p.audienceFemalePct ?? 100) <= 45)) return false;
    if (f.age) {
      const top = Object.entries(p.audienceAges ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (top !== f.age) return false;
    }
    return true;
  });
  const scored = filtered.map(({ p, u }) => ({
    ...p, name: u.name, city: u.city, state: u.state, avatarUrl: u.avatarUrl,
    score: matchScore(target, { ...p, city: u.city, state: u.state, price: p.priceFrom, hasPhoto: Boolean(u.avatarUrl) }),
  }));
  const sorters: Record<string, (a: typeof scored[0], b: typeof scored[0]) => number> = {
    match: (a, b) => b.score - a.score,
    nota: (a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount,
    seguidores: (a, b) => b.followers - a.followers,
    preco: (a, b) => a.priceFrom - b.priceFrom,
    engajamento: (a, b) => b.engagementRate - a.engagementRate,
  };
  scored.sort(sorters[sort] ?? sorters.match);
  // destaque pago: até 3 perfis pagantes (que já passaram pelos filtros) sobem para o topo
  const { items, shownBoostIds } = applyBoosts(scored, (x) => x.userId, await activeBoosts("PERFIL"));
  await recordImpressions(shownBoostIds);
  return items;
}

/** Campanhas abertas que o influenciador (nível `viewerTier`) pode ver */
export async function searchCampaigns(f: Filters, viewerTier: Tier | null, target: MatchTarget & { rating?: number }, sort: string) {
  const where: SQL[] = [liveCampaign(), visibleUser()];
  const allowed = viewerTier ? visibleTiers(viewerTier) : undefined;
  if (allowed) where.push(inArray(campaigns.tier, allowed));
  if (f.tiers?.length) where.push(inArray(campaigns.tier, f.tiers));
  if (f.niches?.length) where.push(arrayOverlaps(campaigns.niches, f.niches));
  if (f.platforms?.length) where.push(arrayOverlaps(campaigns.platforms, f.platforms));
  if (f.state) where.push(or(eq(campaigns.state, f.state), eq(users.state, f.state))!);
  if (f.city) where.push(or(ilike(campaigns.city, f.city), ilike(users.city, f.city))!);
  for (const k of f.keywords ?? []) {
    where.push(or(ilike(campaigns.title, `%${k}%`), ilike(campaigns.description, `%${k}%`), ilike(brandProfiles.companyName, `%${k}%`))!);
  }
  const rows = await db.select({ c: campaigns, b: brandProfiles, u: users })
    .from(campaigns)
    .innerJoin(brandProfiles, eq(brandProfiles.id, campaigns.brandId))
    .innerJoin(users, eq(users.id, brandProfiles.userId))
    .where(and(...where)).orderBy(desc(campaigns.createdAt)).limit(200);

  const scored = rows.map(({ c, b, u }) => ({
    ...c, company: b.companyName, brandUserId: u.id, brandAvatar: u.avatarUrl, brandRating: b.rating, brandReviews: b.reviewsCount,
    brandCity: u.city, brandState: u.state,
    score: matchScore(
      { niches: c.niches, platforms: c.platforms, state: c.state ?? u.state, city: c.city, tier: c.tier },
      { niches: target.niches, platforms: target.platforms, state: target.state, city: target.city, tier: target.tier!, rating: b.rating, reviewsCount: b.reviewsCount },
    ),
  }));
  const sorters: Record<string, (a: typeof scored[0], b: typeof scored[0]) => number> = {
    match: (a, b) => b.score - a.score,
    valor: (a, b) => b.budget - a.budget,
    recentes: (a, b) => +b.createdAt - +a.createdAt,
  };
  scored.sort(sorters[sort] ?? sorters.match);
  const { items, shownBoostIds } = applyBoosts(scored, (x) => x.id, await activeBoosts("CAMPANHA"));
  await recordImpressions(shownBoostIds);
  return items;
}

/** ids dos usuários que `userId` favoritou */
export async function favoriteIds(userId: string) {
  const rows = await db.select({ t: favorites.targetUserId }).from(favorites).where(eq(favorites.userId, userId));
  return new Set(rows.map((r) => r.t));
}
