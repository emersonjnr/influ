// ============================================================
// 🔗 AFILIADOS (cupom com comissão)
// A marca abre UM programa: "seu cliente ganha 10% de desconto, você ganha 8% de cada venda".
// Qualquer criador (inclusive 🌱 Semente) pega o PRÓPRIO cupom (ex.: BIA10) e divulga.
// Cada venda com o cupom (registrada no balcão ou pela API da loja) gera a comissão.
// A marca paga as comissões pela carteira, de uma vez; a Influ fica com FEE_PERCENT da comissão.
// Risco zero para a marca: só paga quando vende.
// ============================================================
import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, affiliatePrograms, coupons, couponUses, users, brandProfiles, transactions, influencerProfiles } from "@/db";
import { DealError } from "./deals";
import { cleanText } from "./moderation";
import { notify } from "./notify";
import { normalizeCode } from "./coupons";
import { visibleUser } from "./visible";
import { FEE_PERCENT, brl } from "./constants";
import type { CurrentUser } from "./auth";

export const AFF_LIMITS = { minPct: 1, maxPct: 50 };

export async function saveProgram(me: CurrentUser, f: { benefit: string; commissionPercent: number; description: string; active: boolean }) {
  if (me.role !== "BRAND" || !me.brand) throw new DealError("Só marcas abrem programa de afiliados.");
  const benefit = cleanText(f.benefit.trim()).slice(0, 80);
  if (benefit.length < 3) throw new DealError("Diga o que o cliente ganha com o cupom (ex.: 10% de desconto).");
  const pct = Math.round(f.commissionPercent);
  if (!(pct >= AFF_LIMITS.minPct && pct <= AFF_LIMITS.maxPct)) throw new DealError(`Comissão de ${AFF_LIMITS.minPct}% a ${AFF_LIMITS.maxPct}% da venda.`);
  const values = { benefit, commissionPercent: pct, description: cleanText(f.description.trim()).slice(0, 600) || null, active: f.active };
  await db.insert(affiliatePrograms).values({ brandId: me.id, ...values }).onConflictDoUpdate({ target: affiliatePrograms.brandId, set: values });
  // o benefício novo vale para os cupons já distribuídos
  await db.update(coupons).set({ benefit, active: f.active }).where(and(eq(coupons.brandId, me.id), sql`${coupons.affiliateProgramId} is not null`));
}

export async function programOf(brandId: string) {
  return db.query.affiliatePrograms.findFirst({ where: eq(affiliatePrograms.brandId, brandId) });
}

/** Programas ativos (para os criadores escolherem) */
export async function listPrograms(limit = 40) {
  return db.select({
    p: affiliatePrograms, brandId: users.id, company: brandProfiles.companyName, segment: brandProfiles.segment, avatarUrl: users.avatarUrl, city: users.city, state: users.state,
    affiliates: sql<number>`(select count(*)::int from ${coupons} c where c.affiliate_program_id = ${affiliatePrograms.id})`,
  }).from(affiliatePrograms).innerJoin(users, eq(users.id, affiliatePrograms.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(eq(affiliatePrograms.active, true), visibleUser())).orderBy(desc(affiliatePrograms.commissionPercent)).limit(limit);
}

export async function joinProgram(me: CurrentUser, programId: string, codeRaw: string) {
  if (me.role !== "INFLUENCER" || !me.influencer) throw new DealError("Só criadores pegam cupom de afiliado.");
  const { awaitingGuardian } = await import("./minors");
  if (awaitingGuardian(me)) throw new DealError("Sua conta está esperando a autorização do seu responsável.");
  const p = await db.query.affiliatePrograms.findFirst({ where: eq(affiliatePrograms.id, programId) });
  if (!p || !p.active) throw new DealError("Este programa não está aceitando afiliados agora.");
  const mine = await db.query.coupons.findFirst({ where: and(eq(coupons.affiliateProgramId, programId), eq(coupons.influencerId, me.id)) });
  if (mine) throw new DealError(`Você já tem o cupom ${mine.code} desta marca.`);
  const code = normalizeCode(codeRaw);
  if (code.length < 4) throw new DealError("Escolha um código com pelo menos 4 letras ou números (ex.: BIA10).");
  const [c] = await db.insert(coupons).values({ brandId: p.brandId, influencerId: me.id, affiliateProgramId: p.id, code, benefit: p.benefit })
    .onConflictDoNothing().returning();
  if (!c) throw new DealError("Esse código já existe nesta marca. Tente outro.");
  await notify({ userId: p.brandId, kind: "SEGUIDOR", group: true, link: "/afiliados", title: "Novo afiliado no seu programa 🔗", body: `${me.name} vai divulgar o cupom ${code}.` });
  return c;
}

/** Cupons de afiliado do criador, com vendas e comissões */
export async function creatorAffiliate(userId: string) {
  return db.select({
    c: coupons, company: brandProfiles.companyName, pct: affiliatePrograms.commissionPercent,
    sales: sql<number>`(select count(*)::int from ${couponUses} u where u.coupon_id = ${coupons.id})`,
    revenue: sql<number>`(select coalesce(sum(u.amount),0)::int from ${couponUses} u where u.coupon_id = ${coupons.id})`,
    pending: sql<number>`(select coalesce(sum(u.commission),0)::int from ${couponUses} u where u.coupon_id = ${coupons.id} and u.commission_paid_at is null)`,
    paid: sql<number>`(select coalesce(sum(u.commission),0)::int from ${couponUses} u where u.coupon_id = ${coupons.id} and u.commission_paid_at is not null)`,
  }).from(coupons).innerJoin(affiliatePrograms, eq(affiliatePrograms.id, coupons.affiliateProgramId)).innerJoin(brandProfiles, eq(brandProfiles.userId, coupons.brandId))
    .where(eq(coupons.influencerId, userId)).orderBy(desc(coupons.createdAt));
}

/** Painel da marca: cada afiliado com vendas e comissão a pagar */
export async function brandAffiliates(brandId: string) {
  return db.select({
    c: coupons, name: users.name, avatarUrl: users.avatarUrl, handle: influencerProfiles.handle, seed: influencerProfiles.seed,
    sales: sql<number>`(select count(*)::int from ${couponUses} u where u.coupon_id = ${coupons.id})`,
    revenue: sql<number>`(select coalesce(sum(u.amount),0)::int from ${couponUses} u where u.coupon_id = ${coupons.id})`,
    pending: sql<number>`(select coalesce(sum(u.commission),0)::int from ${couponUses} u where u.coupon_id = ${coupons.id} and u.commission_paid_at is null)`,
  }).from(coupons).innerJoin(users, eq(users.id, coupons.influencerId)).leftJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .where(and(eq(coupons.brandId, brandId), sql`${coupons.affiliateProgramId} is not null`)).orderBy(desc(coupons.createdAt));
}

/** Comissão de uma venda (chamado ao registrar a venda do cupom) */
export async function commissionFor(couponId: string, amount: number) {
  const [r] = await db.select({ pct: affiliatePrograms.commissionPercent }).from(coupons)
    .innerJoin(affiliatePrograms, eq(affiliatePrograms.id, coupons.affiliateProgramId)).where(eq(coupons.id, couponId));
  return r ? Math.round((amount * r.pct) / 100) : 0;
}

/** A marca paga todas as comissões pendentes de uma vez (sai da carteira dela, entra na carteira de cada criador) */
export async function payCommissions(me: CurrentUser) {
  if (!me.brand) throw new DealError("Só marcas pagam comissões.");
  return db.transaction(async (tx) => {
    const rows = await tx.select({ id: couponUses.id, commission: couponUses.commission, influencerId: coupons.influencerId, code: coupons.code })
      .from(couponUses).innerJoin(coupons, eq(coupons.id, couponUses.couponId))
      .where(and(eq(coupons.brandId, me.id), sql`${coupons.affiliateProgramId} is not null`, isNull(couponUses.commissionPaidAt), sql`${couponUses.commission} > 0`))
      .for("update");
    const total = rows.reduce((a, r) => a + r.commission, 0);
    if (!total) throw new DealError("Não há comissões a pagar agora.");
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${total}` }).where(and(eq(users.id, me.id), sql`${users.balance} >= ${total}`)).returning({ id: users.id });
    if (!ok.length) throw new DealError(`Saldo insuficiente: as comissões somam ${brl(total)}. Recarregue a carteira.`);
    await tx.insert(transactions).values({ userId: me.id, type: "COMISSAO", amount: -total, description: `Comissões de afiliados (${rows.length} venda(s))` });
    const per = new Map<string, { sum: number; codes: Set<string> }>();
    for (const r of rows) { const x = per.get(r.influencerId) ?? { sum: 0, codes: new Set() }; x.sum += r.commission; x.codes.add(r.code); per.set(r.influencerId, x); }
    for (const [uid, x] of per) {
      const fee = Math.round((x.sum * FEE_PERCENT) / 100);
      await tx.update(users).set({ balance: sql`${users.balance} + ${x.sum - fee}` }).where(eq(users.id, uid));
      await tx.insert(transactions).values({ userId: uid, type: "COMISSAO", amount: x.sum - fee, description: `Comissão de afiliado: cupom ${[...x.codes].join(", ")} (${me.brand!.companyName})` });
      if (fee) await tx.insert(transactions).values({ userId: null, type: "TAXA", amount: fee, description: `Taxa sobre comissão de afiliado (${me.brand!.companyName})` });
    }
    await tx.update(couponUses).set({ commissionPaidAt: new Date() }).where(inArray(couponUses.id, rows.map((r) => r.id)));
    return { total, creators: per.size, list: [...per.entries()] };
  }).then(async (r) => {
    for (const [uid, x] of r.list) await notify({ userId: uid, kind: "RECEBIDO", link: "/carteira", title: "💰 Comissão de afiliado na carteira", body: `${me.brand!.companyName} pagou ${brl(x.sum - Math.round((x.sum * FEE_PERCENT) / 100))}.` });
    return { total: r.total, creators: r.creators };
  });
}
