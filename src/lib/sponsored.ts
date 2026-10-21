// ============================================================
// CARDS PATROCINADOS (anúncio nativo, não invasivo)
//
// Regras (CDC art. 36 e CONAR: publicidade tem que ser identificável):
//  - sempre com a etiqueta "Patrocinado" e um "por que estou vendo isto?";
//  - no máximo 1 card a cada 6 itens numa lista e 2 por página;
//  - só anunciantes de DENTRO da Influ (quem comprou destaque), nunca banner de terceiros
//    nem rastreamento: mantém a política "sem cookies de publicidade";
//  - respeita os níveis: só aparece quem já poderia aparecer para você.
// O estoque é o mesmo do destaque pago: quem compra destaque ganha o topo das buscas
// E esses cards entre os resultados. Cada aparição e clique conta no relatório do destaque.
// ============================================================
import "server-only";
import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { db, boosts, users, campaigns, brandProfiles, influencerProfiles } from "@/db";
import type { Tier } from "@/db/schema";
import { visibleTiers, brl, compact } from "./constants";
import { visibleUser, liveCampaign } from "./visible";
import { recordImpressions } from "./boosts";

export const AD_EVERY = 6;
export const MAX_ADS_PER_PAGE = 2;

export type SponsoredItem = {
  boostId: string; kind: "CRIADOR" | "MARCA" | "CAMPANHA"; href: string;
  title: string; sub: string; image: string | null; cta: string; highlight?: string;
};

function shuffle<T>(a: T[]) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/**
 * Escolhe até `n` patrocinados para quem está vendo.
 * Marca vê criadores que pagaram destaque; criador vê campanhas e marcas que pagaram.
 */
export async function pickSponsored(viewer: { id: string; role: string; tier: Tier }, n = MAX_ADS_PER_PAGE, exclude: string[] = []) {
  if (viewer.role !== "INFLUENCER" && viewer.role !== "BRAND") return [];
  const now = new Date();
  const tiers = visibleTiers(viewer.tier);
  const live = await db.select({ id: boosts.id, userId: boosts.userId, kind: boosts.kind, campaignId: boosts.campaignId })
    .from(boosts).where(and(lte(boosts.startsAt, now), gt(boosts.endsAt, now), inArray(boosts.tier, tiers)));
  const pool = live.filter((b) => b.userId !== viewer.id && !exclude.includes(b.userId) && !(b.campaignId && exclude.includes(b.campaignId)));
  if (!pool.length) return [];
  const out: SponsoredItem[] = [];

  if (viewer.role === "BRAND") {
    const ids = pool.filter((b) => b.kind === "PERFIL").map((b) => b.userId);
    if (!ids.length) return [];
    const rows = await db.select({ u: users, p: influencerProfiles }).from(users).innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
      .where(and(inArray(users.id, ids), visibleUser(), eq(influencerProfiles.seed, false), inArray(influencerProfiles.tier, tiers)));
    for (const { u, p } of rows) {
      const b = pool.find((x) => x.kind === "PERFIL" && x.userId === u.id)!;
      out.push({ boostId: b.id, kind: "CRIADOR", href: `/influenciadores/${u.id}?d=${b.id}`, title: u.name, image: u.avatarUrl,
        sub: `${p.niches.slice(0, 2).join(", ")} · ${compact(p.followers)} seguidores`, highlight: `a partir de ${brl(p.priceFrom)}`, cta: "Ver perfil" });
    }
  } else {
    const campIds = pool.filter((b) => b.kind === "CAMPANHA" && b.campaignId).map((b) => b.campaignId!);
    if (campIds.length) {
      const rows = await db.select({ c: campaigns, b: brandProfiles, u: users }).from(campaigns)
        .innerJoin(brandProfiles, eq(brandProfiles.id, campaigns.brandId)).innerJoin(users, eq(users.id, brandProfiles.userId))
        .where(and(inArray(campaigns.id, campIds), liveCampaign(), visibleUser()));
      for (const { c, b, u } of rows) {
        const bo = pool.find((x) => x.campaignId === c.id)!;
        out.push({ boostId: bo.id, kind: "CAMPANHA", href: `/campanhas/${c.id}?d=${bo.id}`, title: c.title, image: c.imageUrl ?? u.avatarUrl,
          sub: c.summary ?? `${b.companyName} · ${b.segment}`, highlight: `até ${brl(c.budget)}`, cta: "Ver campanha" });
      }
    }
    const brandIds = pool.filter((b) => b.kind === "PERFIL").map((b) => b.userId);
    if (brandIds.length) {
      const rows = await db.select({ u: users, b: brandProfiles }).from(users).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
        .where(and(inArray(users.id, brandIds), visibleUser(), inArray(brandProfiles.tier, tiers)));
      for (const { u, b } of rows) {
        const bo = pool.find((x) => x.kind === "PERFIL" && x.userId === u.id)!;
        out.push({ boostId: bo.id, kind: "MARCA", href: `/marcas/${u.id}?d=${bo.id}`, title: b.companyName, image: u.avatarUrl,
          sub: b.lookingFor ?? b.segment, cta: "Conhecer a marca" });
      }
    }
  }
  const picked = shuffle(out).slice(0, n);
  await recordImpressions(picked.map((p) => p.boostId));
  return picked;
}

/** Intercala patrocinados numa lista: 1 a cada AD_EVERY itens, começando na posição `first` */
export function interleave<T>(list: T[], ads: SponsoredItem[], first = 3): (T | { ad: SponsoredItem })[] {
  const out: (T | { ad: SponsoredItem })[] = [];
  let a = 0;
  list.forEach((item, i) => {
    out.push(item);
    if (a < ads.length && (i + 1 === first || (i + 1 > first && (i + 1 - first) % AD_EVERY === 0))) out.push({ ad: ads[a++] });
  });
  return out;
}
export const isAd = (x: unknown): x is { ad: SponsoredItem } => !!x && typeof x === "object" && "ad" in x;
