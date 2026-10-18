// ============================================================
// HYPE DA COMUNIDADE ("haypar")
//
// O que é: um "apoio" que qualquer conta dá a um criador ou marca que admira.
// Por que é LIMITADO (e não um "subir para o topo de graça"):
//  - se fosse ilimitado, ninguém pagaria destaque e viraria guerra de contas falsas;
//  - então: 3 hypes por semana por conta, 1 por perfil, vale 7 dias e some;
//  - não dá para hypar a si mesmo, nem quem tem parceria em andamento com você (troca de favor);
//  - conta nova (menos de 3 dias) ainda não hypa; o mesmo IP tem um teto semanal (anti-robô).
// Onde aparece: na faixa "🔥 Em alta pela comunidade", SEPARADA do destaque pago,
// e como contador no perfil. É igual para Grátis e Pro: popularidade não se compra.
// ============================================================
import "server-only";
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db, hypes, users, deals, influencerProfiles, brandProfiles } from "@/db";
import { DealError } from "./deals";
import { visibleUser } from "./visible";
import { visibleTiers } from "./constants";
import { awaitingGuardian } from "./minors";
import type { Tier } from "@/db/schema";

export const HYPES_PER_WEEK = 3;
export const HYPE_DAYS = 7;
const MIN_ACCOUNT_DAYS = 3;
const IP_WEEKLY_CAP = 12;
const since = () => new Date(Date.now() - HYPE_DAYS * 86400_000);
const ACTIVE = ["NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO", "ENTREGUE", "DISPUTA"] as const;

type Me = { id: string; role: string; createdAt: Date; birthDate: string | null; guardianConsentAt: Date | null };

export async function hypeStatus(me: Me, targetId: string) {
  const [[c], [mine], [used]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(hypes).where(and(eq(hypes.targetUserId, targetId), gt(hypes.createdAt, since()))),
    db.select({ id: hypes.id }).from(hypes).where(and(eq(hypes.fromUserId, me.id), eq(hypes.targetUserId, targetId), gt(hypes.createdAt, since()))),
    db.select({ n: sql<number>`count(*)::int` }).from(hypes).where(and(eq(hypes.fromUserId, me.id), gt(hypes.createdAt, since()))),
  ]);
  const left = Math.max(0, HYPES_PER_WEEK - (used?.n ?? 0));
  const can = me.id !== targetId && (me.role === "INFLUENCER" || me.role === "BRAND");
  return { count: c?.n ?? 0, mine: !!mine, left, can };
}
export type HypeStatus = Awaited<ReturnType<typeof hypeStatus>>;

/** Dá ou retira o hype (retirar devolve o hype da semana) */
export async function toggleHype(me: Me, targetId: string, ip: string) {
  const existing = await db.query.hypes.findFirst({ where: and(eq(hypes.fromUserId, me.id), eq(hypes.targetUserId, targetId), gt(hypes.createdAt, since())) });
  if (existing) { await db.delete(hypes).where(eq(hypes.id, existing.id)); return false; }

  if (me.role !== "INFLUENCER" && me.role !== "BRAND") throw new DealError("O hype é para criadores e marcas.");
  if (me.id === targetId) throw new DealError("Não dá para hypar o próprio perfil 😉");
  if (Date.now() - me.createdAt.getTime() < MIN_ACCOUNT_DAYS * 86400_000) throw new DealError(`Contas novas podem hypar depois de ${MIN_ACCOUNT_DAYS} dias. É para evitar perfis falsos.`);
  if (awaitingGuardian(me)) throw new DealError("Sua conta ainda espera a autorização do responsável.");
  const target = await db.query.users.findFirst({ where: and(eq(users.id, targetId), visibleUser()) });
  if (!target || (target.role !== "INFLUENCER" && target.role !== "BRAND")) throw new DealError("Perfil não encontrado.");
  const partner = await db.query.deals.findFirst({ where: and(inArray(deals.status, [...ACTIVE]), or(
    and(eq(deals.brandId, me.id), eq(deals.influencerId, targetId)), and(eq(deals.brandId, targetId), eq(deals.influencerId, me.id)))) });
  if (partner) throw new DealError("Vocês têm uma parceria em andamento. Hype é para reconhecer, não para trocar favor. Depois de concluir, pode!");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(hypes).where(and(eq(hypes.fromUserId, me.id), gt(hypes.createdAt, since())));
  if (n >= HYPES_PER_WEEK) throw new DealError(`Você já deu seus ${HYPES_PER_WEEK} hypes desta semana. Eles voltam 7 dias depois de cada um.`);
  const { rateLimit } = await import("./security");
  if (!(await rateLimit(`hype:ip:${ip}`, IP_WEEKLY_CAP, HYPE_DAYS * 86400))) throw new DealError("Muitos hypes saindo da mesma rede. Tente de novo mais tarde.");
  await db.insert(hypes).values({ fromUserId: me.id, targetUserId: targetId });
  return true;
}

/** Faixa "Em alta pela comunidade": quem mais recebeu hypes nos últimos 7 dias (mínimo 2) */
export async function trending(kind: "INFLUENCER" | "BRAND", viewerTier: Tier | null, limit = 8) {
  const tiers = viewerTier ? visibleTiers(viewerTier) : null;
  const score = sql<number>`count(distinct ${hypes.fromUserId})::int`;
  if (kind === "INFLUENCER") {
    const rows = await db.select({ userId: users.id, name: users.name, avatarUrl: users.avatarUrl, handle: influencerProfiles.handle, tier: influencerProfiles.tier, niches: influencerProfiles.niches, followers: influencerProfiles.followers, hypes: score })
      .from(hypes).innerJoin(users, eq(users.id, hypes.targetUserId)).innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
      .where(and(gt(hypes.createdAt, since()), visibleUser(), tiers ? inArray(influencerProfiles.tier, tiers) : undefined))
      .groupBy(users.id, influencerProfiles.id).having(sql`count(distinct ${hypes.fromUserId}) >= 2`).orderBy(desc(score)).limit(limit);
    return rows.map((r) => ({ ...r, href: `/influenciadores/${r.userId}`, sub: r.handle }));
  }
  const rows = await db.select({ userId: users.id, name: brandProfiles.companyName, avatarUrl: users.avatarUrl, handle: brandProfiles.segment, tier: brandProfiles.tier, niches: sql<string[]>`array[]::text[]`, followers: sql<number>`0`, hypes: score })
    .from(hypes).innerJoin(users, eq(users.id, hypes.targetUserId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(gt(hypes.createdAt, since()), visibleUser(), tiers ? inArray(brandProfiles.tier, tiers) : undefined))
    .groupBy(users.id, brandProfiles.id).having(sql`count(distinct ${hypes.fromUserId}) >= 2`).orderBy(desc(score)).limit(limit);
  return rows.map((r) => ({ ...r, href: `/marcas/${r.userId}`, sub: r.handle }));
}
export type TrendingItem = Awaited<ReturnType<typeof trending>>[number];

/** Total de hypes dados na semana (métrica para o painel do admin / pitch) */
export async function hypeWeekTotal() {
  const [{ n, givers }] = await db.select({ n: sql<number>`count(*)::int`, givers: sql<number>`count(distinct ${hypes.fromUserId})::int` }).from(hypes).where(gt(hypes.createdAt, since()));
  return { n, givers };
}
