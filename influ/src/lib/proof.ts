// "Comprovado na Influ": números que a plataforma registrou (não são autodeclarados).
// É o diferencial do perfil: seguidores qualquer um informa; entregas no prazo,
// alcance com print e vendas por cupom só quem trabalhou de verdade tem.
import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, deals, coupons, couponUses, brandProfiles, users } from "@/db";

export async function influencerProof(userId: string) {
  const [s] = await db.select({
    done: sql<number>`count(*) filter (where ${deals.status} = 'CONCLUIDA')::int`,
    delivered: sql<number>`count(*) filter (where ${deals.deliveredAt} is not null)::int`,
    onTime: sql<number>`count(*) filter (where ${deals.deliveredAt} is not null and (${deals.deadline} is null or ${deals.deliveredAt} <= ${deals.deadline}))::int`,
    proposals: sql<number>`count(*) filter (where ${deals.createdById} <> ${deals.influencerId})::int`,
    answered: sql<number>`count(*) filter (where "deals"."created_by_id" <> "deals"."influencer_id" and exists (select 1 from "messages" m where m.deal_id = "deals"."id" and m.sender_id = "deals"."influencer_id" and not m.is_system))::int`,
    results: sql<number>`count(*) filter (where ${deals.metricsSubmittedAt} is not null)::int`,
    avgReach: sql<number>`coalesce(avg(${deals.metricsReach}) filter (where ${deals.metricsSubmittedAt} is not null), 0)::int`,
    brands: sql<number>`count(distinct ${deals.brandId}) filter (where ${deals.status} = 'CONCLUIDA')::int`,
  }).from(deals).where(eq(deals.influencerId, userId));
  const [rep] = await db.select({ n: sql<number>`count(*)::int` }).from(
    db.select({ b: deals.brandId }).from(deals).where(and(eq(deals.influencerId, userId), eq(deals.status, "CONCLUIDA"))).groupBy(deals.brandId).having(sql`count(*) >= 2`).as("r"));
  const [sales] = await db.select({ revenue: sql<number>`coalesce(sum(${couponUses.amount}),0)::int`, uses: sql<number>`count(${couponUses.id})::int` })
    .from(coupons).leftJoin(couponUses, eq(couponUses.couponId, coupons.id)).where(eq(coupons.influencerId, userId));
  return {
    done: s.done, brands: s.brands, repeatBrands: rep?.n ?? 0,
    onTimeRate: s.delivered ? Math.round((s.onTime / s.delivered) * 100) : null,
    // com poucas propostas a taxa engana (1 de 1 = 0% ou 100%): só mostramos a partir de 3
    responseRate: s.proposals >= 3 ? Math.round((s.answered / s.proposals) * 100) : null,
    results: s.results, avgReach: s.avgReach, sales: sales.revenue, salesCount: sales.uses,
  };
}
export type Proof = Awaited<ReturnType<typeof influencerProof>>;

/** Trabalhos concluídos com números (alcance e vendas), para a seção "Resultados" */
export async function influencerCases(userId: string, limit = 6) {
  const rows = await db.select({
    id: deals.id, title: deals.title, platform: deals.platform, completedAt: deals.completedAt, reach: deals.metricsReach, views: deals.metricsViews,
    clicks: deals.metricsClicks, showcase: sql<boolean>`${deals.showcaseBrand} and ${deals.showcaseInfluencer}`,
    company: brandProfiles.companyName, segment: brandProfiles.segment, brandUserId: users.id, brandAvatar: users.avatarUrl,
    sales: sql<number>`(select coalesce(sum(cu.amount),0)::int from ${coupons} c join ${couponUses} cu on cu.coupon_id = c.id where c.deal_id = ${deals.id})`,
  }).from(deals).innerJoin(users, eq(users.id, deals.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(eq(deals.influencerId, userId), eq(deals.status, "CONCLUIDA")))
    .orderBy(sql`${deals.metricsReach} desc nulls last`, desc(deals.completedAt)).limit(limit);
  return rows;
}

/** "Comprovado na Influ" do lado da marca: o que o criador quer saber antes de aceitar
 *  (ela paga? aprova rápido? briga? volta a contratar?) */
export async function brandProof(userId: string) {
  const [s] = await db.select({
    done: sql<number>`count(*) filter (where ${deals.status} = 'CONCLUIDA')::int`,
    invested: sql<number>`coalesce(sum(${deals.amount} + coalesce(${deals.barterValue},0)) filter (where ${deals.status} = 'CONCLUIDA'), 0)::int`,
    creators: sql<number>`count(distinct ${deals.influencerId}) filter (where ${deals.status} = 'CONCLUIDA')::int`,
    paid: sql<number>`count(*) filter (where ${deals.paidAt} is not null)::int`,
    disputed: sql<number>`count(*) filter (where ${deals.paidAt} is not null and ${deals.disputeReason} is not null)::int`,
    approveDays: sql<number | null>`avg(extract(epoch from ${deals.completedAt} - ${deals.deliveredAt}) / 86400) filter (where ${deals.status} = 'CONCLUIDA' and ${deals.deliveredAt} is not null)::float`,
    reach: sql<number>`coalesce(sum(${deals.metricsReach}) filter (where ${deals.metricsSubmittedAt} is not null), 0)::bigint::float`,
    barter: sql<number>`count(*) filter (where ${deals.status} = 'CONCLUIDA' and ${deals.paymentType} <> 'DINHEIRO')::int`,
  }).from(deals).where(eq(deals.brandId, userId));
  const [rep] = await db.select({ n: sql<number>`count(*)::int` }).from(
    db.select({ i: deals.influencerId }).from(deals).where(and(eq(deals.brandId, userId), eq(deals.status, "CONCLUIDA"))).groupBy(deals.influencerId).having(sql`count(*) >= 2`).as("r"));
  return {
    done: s.done, invested: s.invested, creators: s.creators, repeatCreators: rep?.n ?? 0, reach: s.reach, barter: s.barter,
    // com poucas parcerias pagas a taxa engana: só a partir de 3
    noDisputeRate: s.paid >= 3 ? Math.round(((s.paid - s.disputed) / s.paid) * 100) : null,
    approveDays: s.approveDays === null ? null : Math.max(0, s.approveDays),
  };
}

/** Criadores com quem a marca já trabalhou (só os que aceitaram aparecer) */
export async function brandCreators(userId: string, limit = 8) {
  return db.select({
    id: users.id, name: users.name, avatar: users.avatarUrl, n: sql<number>`count(*)::int`,
  }).from(deals).innerJoin(users, eq(users.id, deals.influencerId))
    .where(and(eq(deals.brandId, userId), eq(deals.status, "CONCLUIDA"), sql`${deals.showcaseBrand} and ${deals.showcaseInfluencer}`))
    .groupBy(users.id, users.name, users.avatarUrl).orderBy(sql`count(*) desc`).limit(limit);
}
