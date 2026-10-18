// ASSINATURA DO PLANO PRO
// A mensalidade sai do saldo da carteira e vira receita recorrente da Influ (transação ASSINATURA).
// Renovação: o cron diário tenta renovar quem vence nas próximas 24h e está com "renovar sozinho" ligado.
// Sem saldo: avisamos e o plano volta para o Grátis quando vencer (nada é apagado; só os limites voltam).
import "server-only";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { db, users, transactions, adminActions } from "@/db";
import { DealError } from "./deals";
import { notify } from "./notify";
import { brl, dateBR } from "./constants";
import { PLAN_DAYS, PLAN_PRICE, activePlan, type PlanRole } from "./plans";

type Payer = { id: string; role: string; plan: string; planUntil: Date | null };

function priceFor(role: string) {
  if (role !== "INFLUENCER" && role !== "BRAND") throw new DealError("O plano Pro é para criadores e marcas.");
  return PLAN_PRICE[role as PlanRole];
}

/** Cobra 1 mês do saldo e estende o Pro (se já é Pro, soma a partir do vencimento atual) */
async function charge(u: Payer, why: "ASSINAR" | "RENOVAR") {
  const price = priceFor(u.role);
  return db.transaction(async (tx) => {
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${price}` })
      .where(and(eq(users.id, u.id), gte(users.balance, price))).returning({ id: users.id });
    if (!ok.length) throw new DealError(`Saldo insuficiente: o Pro custa ${brl(price)}/mês. Adicione saldo na Carteira.`);
    const from = activePlan(u) === "PRO" && u.planUntil ? u.planUntil : new Date();
    const until = new Date(from.getTime() + PLAN_DAYS * 86400_000);
    await tx.update(users).set({ plan: "PRO", planUntil: until, ...(why === "ASSINAR" ? { planAutoRenew: true } : {}) }).where(eq(users.id, u.id));
    await tx.insert(transactions).values({ userId: u.id, type: "ASSINATURA", amount: -price, description: `Plano Pro: ${why === "ASSINAR" ? "assinatura" : "renovação"} até ${dateBR(until)}` });
    return until;
  });
}

export async function subscribe(me: Payer) {
  const until = await charge(me, "ASSINAR");
  await notify({ userId: me.id, kind: "CONTA", link: "/planos", title: "Bem-vindo(a) ao Pro ⭐", body: `Seu plano vale até ${dateBR(until)} e renova sozinho com o saldo da carteira.` });
  return until;
}

export async function setAutoRenew(userId: string, on: boolean) {
  await db.update(users).set({ planAutoRenew: on }).where(eq(users.id, userId));
}

/** Cron diário: renova quem vence em até 24h. Devolve quantos renovaram / falharam. */
export async function renewDue() {
  const due = await db.select({ id: users.id, role: users.role, plan: users.plan, planUntil: users.planUntil, auto: users.planAutoRenew })
    .from(users).where(and(eq(users.plan, "PRO"), lt(users.planUntil, new Date(Date.now() + 86400_000)), sql`${users.deletedAt} is null`));
  let renewed = 0, failed = 0;
  for (const u of due) {
    const expired = !u.planUntil || u.planUntil <= new Date();
    if (!u.auto) {
      if (expired) { await db.update(users).set({ plan: "GRATIS", planUntil: null }).where(eq(users.id, u.id)); }
      continue;
    }
    try { await charge(u, "RENOVAR"); renewed++; }
    catch {
      failed++;
      if (expired) {
        await db.update(users).set({ plan: "GRATIS", planUntil: null }).where(eq(users.id, u.id));
        await notify({ userId: u.id, kind: "CONTA", link: "/planos", title: "Seu Pro venceu", body: "Não havia saldo para renovar. Sua conta voltou para o Grátis; nada foi apagado." });
      } else {
        await notify({ userId: u.id, kind: "CONTA", link: "/carteira", title: "Seu Pro vence amanhã", body: `Adicione ${brl(priceFor(u.role))} de saldo para renovar sozinho.` });
      }
    }
  }
  return { renewed, failed };
}

/** Equipe da Influ dá Pro de cortesia (parceiros, demo para investidor, compensação) */
export async function grantPro(admin: { id: string; role: string }, userId: string, days: number, reason: string) {
  if (admin.role !== "ADMIN") throw new DealError("Apenas a equipe da Influ.");
  if (!(days >= 1 && days <= 365)) throw new DealError("Escolha de 1 a 365 dias.");
  if (reason.trim().length < 5) throw new DealError("Escreva o motivo.");
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u || (u.role !== "INFLUENCER" && u.role !== "BRAND")) throw new DealError("O Pro é para criadores e marcas.");
  const from = activePlan(u) === "PRO" && u.planUntil ? u.planUntil : new Date();
  const until = new Date(from.getTime() + days * 86400_000);
  await db.update(users).set({ plan: "PRO", planUntil: until, planAutoRenew: false }).where(eq(users.id, userId));
  await db.insert(adminActions).values({ adminId: admin.id, userId, action: "PRO_CORTESIA", reason: reason.trim().slice(0, 500), until });
  await notify({ userId, kind: "CONTA", link: "/planos", title: "Você ganhou o Pro de cortesia ⭐", body: `Válido até ${dateBR(until)}. Aproveite!` });
  return until;
}

/** Números de assinatura para o painel do admin (e o pitch) */
export async function planMetrics() {
  const r = await db.execute(sql`
    select
      count(*) filter (where role = 'INFLUENCER' and deleted_at is null)::int as influencers,
      count(*) filter (where role = 'BRAND' and deleted_at is null)::int as brands,
      count(*) filter (where role = 'INFLUENCER' and plan = 'PRO' and plan_until > now())::int as pro_influencers,
      count(*) filter (where role = 'BRAND' and plan = 'PRO' and plan_until > now())::int as pro_brands
    from users`);
  const row = r.rows[0] as { influencers: number; brands: number; pro_influencers: number; pro_brands: number };
  const mrr = row.pro_influencers * PLAN_PRICE.INFLUENCER + row.pro_brands * PLAN_PRICE.BRAND;
  const total = row.influencers + row.brands;
  return { ...row, mrr, conversion: total ? (row.pro_influencers + row.pro_brands) / total : 0 };
}
