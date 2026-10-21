// ============================================================
// Destaque pago: compra, quem está em destaque agora, e métricas.
// Regras de transparência: o destaque respeita os níveis e os filtros
// da busca (só sobe quem já apareceria) e é sempre identificado como
// "Destaque" — exigência do CDC/CONAR para conteúdo patrocinado.
// ============================================================
import "server-only";
import { and, eq, gt, inArray, lte, sql, desc } from "drizzle-orm";
import { db, boosts, users, transactions, campaigns } from "@/db";
import type { Tier } from "@/db/schema";
import { BOOST_SLOTS, boostPrice, brl, visibleTiers as visibleTiersOf } from "./constants";
import { DealError } from "./deals";
import type { CurrentUser } from "./auth";
import { planLimits } from "./plans";

/** Preço com desconto, arredondado para reais inteiros */
export const discounted = (cents: number, pct: number) => (pct ? Math.max(100, Math.round((cents * (1 - pct)) / 100) * 100) : cents);

export async function buyBoost(me: CurrentUser, kind: "PERFIL" | "CAMPANHA", days: number, campaignId?: string | null) {
  let tier: Tier;
  let label: string;
  if (kind === "CAMPANHA") {
    if (!me.brand || !campaignId) throw new DealError("Escolha a campanha que vai ficar em destaque.");
    const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, campaignId) });
    if (!c || c.brandId !== me.brand.id) throw new DealError("Campanha não encontrada.");
    if (!c.open) throw new DealError("Reabra a campanha antes de destacá-la.");
    if (c.publishAt && c.publishAt > new Date()) throw new DealError("A campanha está agendada. Destaque depois que ela for publicada.");
    tier = c.tier; label = `Destaque da campanha "${c.title}" (${days} dias)`;
  } else {
    if (me.influencer?.seed) throw new DealError("O destaque pago abre quando você sair do nível Semente 🌱 (as marcas ainda não veem Sementes na busca).");
    tier = (me.influencer?.tier ?? me.brand?.tier)!;
    if (!tier) throw new DealError("Perfil incompleto.");
    label = `Destaque do perfil (${days} dias)`;
  }
  // assinantes Pro têm desconto no destaque (veja lib/plans.ts)
  const amount = discounted(boostPrice(tier, days), planLimits(me).boostDiscount);

  return db.transaction(async (tx) => {
    const paid = await tx.update(users).set({ balance: sql`${users.balance} - ${amount}` })
      .where(and(eq(users.id, me.id), sql`${users.balance} >= ${amount}`)).returning({ id: users.id });
    if (!paid.length) throw new DealError(`Saldo insuficiente: o destaque custa ${brl(amount)}. Adicione saldo na carteira.`);

    // Se já existe um destaque ativo para o mesmo alvo, o novo começa quando o atual termina (soma dias)
    const [current] = await tx.select().from(boosts).where(and(
      eq(boosts.userId, me.id), eq(boosts.kind, kind),
      campaignId ? eq(boosts.campaignId, campaignId) : sql`true`,
      gt(boosts.endsAt, new Date()),
    )).orderBy(desc(boosts.endsAt)).limit(1);
    const startsAt = current ? current.endsAt : new Date();
    const endsAt = new Date(startsAt.getTime() + days * 86400_000);

    const [b] = await tx.insert(boosts).values({
      userId: me.id, kind, campaignId: kind === "CAMPANHA" ? campaignId! : null, tier, days, amount, startsAt, endsAt,
    }).returning();
    await tx.insert(transactions).values({ userId: me.id, type: "DESTAQUE", amount: -amount, description: label });
    return b;
  });
}

/** Destaques ativos agora. Retorna mapa alvo → id do destaque */
export async function activeBoosts(kind: "PERFIL" | "CAMPANHA") {
  const now = new Date();
  const rows = await db.select({ id: boosts.id, userId: boosts.userId, campaignId: boosts.campaignId })
    .from(boosts).where(and(eq(boosts.kind, kind), lte(boosts.startsAt, now), gt(boosts.endsAt, now)));
  const map = new Map<string, string>();
  for (const r of rows) map.set(kind === "PERFIL" ? r.userId : r.campaignId!, r.id);
  return map;
}

/**
 * Coloca até BOOST_SLOTS itens em destaque no topo da lista.
 * Se houver mais destaques do que vagas, eles se revezam (sorteio a cada busca),
 * para que todo mundo que pagou apareça.
 */
export function applyBoosts<T>(list: T[], keyOf: (t: T) => string, active: Map<string, string>) {
  const boosted = list.filter((x) => active.has(keyOf(x)));
  for (let i = boosted.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [boosted[i], boosted[j]] = [boosted[j], boosted[i]];
  }
  const top = boosted.slice(0, BOOST_SLOTS);
  const topKeys = new Set(top.map(keyOf));
  const rest = list.filter((x) => !topKeys.has(keyOf(x)));
  return {
    items: [...top.map((x) => ({ ...x, boostId: active.get(keyOf(x))! })), ...rest.map((x) => ({ ...x, boostId: null as string | null }))],
    shownBoostIds: top.map((x) => active.get(keyOf(x))!),
  };
}

export async function recordImpressions(ids: string[]) {
  if (!ids.length) return;
  await db.update(boosts).set({ impressions: sql`${boosts.impressions} + 1` }).where(inArray(boosts.id, ids));
}
export async function recordClick(id: string | undefined) {
  if (!id) return;
  await db.update(boosts).set({ clicks: sql`${boosts.clicks} + 1` }).where(eq(boosts.id, id));
}

/** Marcas com destaque de perfil ativo, visíveis para o nível de quem está olhando */
export async function featuredBrands(viewerTier: Tier, limit = 6) {
  const active = await activeBoosts("PERFIL");
  if (!active.size) return [];
  const rows = await db.query.users.findMany({
    where: and(inArray(users.id, [...active.keys()]), eq(users.role, "BRAND")),
    with: { brand: true },
  });
  const allowed = visibleTiersOf(viewerTier);
  const list = rows.filter((u) => u.brand && allowed.includes(u.brand.tier))
    .sort(() => Math.random() - 0.5).slice(0, limit)
    .map((u) => ({ userId: u.id, name: u.brand!.companyName, segment: u.brand!.segment, city: u.city, state: u.state, avatarUrl: u.avatarUrl, tier: u.brand!.tier, boostId: active.get(u.id)! }));
  await recordImpressions(list.map((x) => x.boostId));
  return list;
}
