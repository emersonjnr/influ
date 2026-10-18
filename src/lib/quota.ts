// ============================================================
// Limite diário de candidaturas/propostas
//
// Por que existe: sem limite, um influenciador se candidata a TODAS as
// campanhas e a marca recebe centenas de mensagens genéricas. Com limite,
// cada candidatura é pensada — e quem quer mais compra um pacote.
//
// O que conta: INICIAR uma parceria nova (candidatar-se a campanha,
// contratar serviço, propor parceria). Conversar numa parceria que já
// existe não conta, e "Repetir parceria" também não (é cliente fiel!).
// O dia vira à meia-noite de Brasília.
// ============================================================
import "server-only";
import { and, eq, gt, gte, isNull, sql } from "drizzle-orm";
import { db, deals, users, transactions } from "@/db";
import { DealError } from "./deals";
import { brl } from "./constants";

import { activePlan, planLimits } from "./plans";

/** Limite do plano Grátis (o Pro tem mais — veja lib/plans.ts) */
export const DAILY_LIMIT: Record<string, number> = { INFLUENCER: 5, BRAND: 15 };
export const CREDIT_PACK = { size: 5, price: 490 }; // +5 por R$ 4,90

const startOfTodaySP = sql`(date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')`;

export async function quotaStatus(user: { id: string; role: string }) {
  const [[u], [c]] = await Promise.all([
    db.select({ extra: users.extraCredits, plan: users.plan, planUntil: users.planUntil, role: users.role }).from(users).where(eq(users.id, user.id)),
    db.select({ n: sql<number>`count(*)::int` }).from(deals).where(and(
      eq(deals.createdById, user.id), isNull(deals.repeatOfId), gte(deals.createdAt, startOfTodaySP),
    )),
  ]);
  const limit = u ? planLimits(u).dailyStarts : 0;
  const pro = u ? activePlan(u) === "PRO" : false;
  const used = c?.n ?? 0, extra = u?.extra ?? 0;
  const freeLeft = Math.max(0, limit - used);
  return { limit, used, extra, freeLeft, left: freeLeft + extra, unlimited: !limit, pro };
}
export type Quota = Awaited<ReturnType<typeof quotaStatus>>;

/** Chamado logo antes de criar a parceria: usa a cota grátis ou gasta 1 crédito extra */
export async function consumeQuota(user: { id: string; role: string }, isRepeat: boolean) {
  if (isRepeat || user.role === "ADMIN") return;
  const q = await quotaStatus(user);
  if (q.unlimited || q.freeLeft > 0) return;
  const took = await db.update(users).set({ extraCredits: sql`${users.extraCredits} - 1` })
    .where(and(eq(users.id, user.id), gt(users.extraCredits, 0))).returning({ id: users.id });
  if (!took.length) {
    const what = user.role === "BRAND" ? "propostas" : "candidaturas";
    throw new DealError(
      `Você já usou as ${q.limit} ${what} de hoje. Amanhã renova! Se não quiser esperar, compre +${CREDIT_PACK.size} por ${brl(CREDIT_PACK.price)} na Carteira${q.pro ? "" : " ou assine o Pro (mais por dia)"}.`);
  }
}

/** Compra de pacote: sai do saldo da carteira e vira receita da Influ */
export async function buyCreditPack(me: { id: string }) {
  await db.transaction(async (tx) => {
    const ok = await tx.update(users).set({
      balance: sql`${users.balance} - ${CREDIT_PACK.price}`, extraCredits: sql`${users.extraCredits} + ${CREDIT_PACK.size}`,
    }).where(and(eq(users.id, me.id), gte(users.balance, CREDIT_PACK.price))).returning({ id: users.id });
    if (!ok.length) throw new DealError(`Saldo insuficiente. Adicione pelo menos ${brl(CREDIT_PACK.price)} na carteira.`);
    await tx.insert(transactions).values({ userId: me.id, type: "CREDITOS", amount: -CREDIT_PACK.price, description: `Pacote +${CREDIT_PACK.size} candidaturas` });
  });
}
