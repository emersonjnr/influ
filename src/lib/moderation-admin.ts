// MODERAÇÃO DE CONTAS (equipe da Influ)
// Escada de punição: advertência → suspensão por X dias → banimento. Tudo fica registrado
// em admin_actions (quem fez, quando e por quê) e a pessoa recebe aviso por e-mail.
import "server-only";
import { and, desc, eq, gt, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, users, deals, messages, adminActions, influencerProfiles, brandProfiles, offers, campaigns, collabs, payouts, distributedCampaigns } from "@/db";
import type { CurrentUser } from "./auth";
import { DealError } from "./deals";
import { deleteAccount, deletionBlockers } from "./account";
import { notify } from "./notify";
import { CHAT_BLOCK_HOURS, MAX_STRIKES, dateBR } from "./constants";

export type AccountStatus = "ATIVO" | "SUSPENSO" | "BANIDO";

export { isBlocked, blockedMessage } from "./account-status";
/** Filtro SQL para listas públicas: só contas ativas (ou com suspensão já vencida) */
export const visibleUserSql = () =>
  sql`(${users.deletedAt} is null and (${users.status} = 'ATIVO' or (${users.status} = 'SUSPENSO' and ${users.suspendedUntil} < now())))`;

// ---------------- lista e detalhe ----------------
export type UserFilter = { q?: string; role?: string; status?: string; strikes?: boolean; page?: number };
export async function listAccounts(f: UserFilter) {
  const where: SQL[] = [sql`${users.deletedAt} is null`];
  if (f.q?.trim()) {
    const k = `%${f.q.trim()}%`;
    where.push(or(ilike(users.name, k), ilike(users.email, k), ilike(influencerProfiles.handle, k), ilike(brandProfiles.companyName, k))!);
  }
  if (f.role && ["INFLUENCER", "BRAND", "AGENCY", "ADMIN"].includes(f.role)) where.push(eq(users.role, f.role as "INFLUENCER"));
  if (f.status === "BLOQUEADAS") where.push(sql`not ${visibleUserSql()}`);
  else if (f.status === "ATIVAS") where.push(visibleUserSql());
  if (f.strikes) where.push(gt(users.strikes, 0));
  const page = Math.max(1, f.page ?? 1), size = 30;
  const rows = await db.select({
    id: users.id, name: users.name, email: users.email, role: users.role, avatarUrl: users.avatarUrl, city: users.city, state: users.state,
    status: users.status, suspendedUntil: users.suspendedUntil, strikes: users.strikes, createdAt: users.createdAt, balance: users.balance,
    company: brandProfiles.companyName, handle: influencerProfiles.handle, tier: sql<string | null>`coalesce(${influencerProfiles.tier}::text, ${brandProfiles.tier}::text)`,
    disputes: sql<number>`(select count(*)::int from ${deals} d where (d.brand_id = ${users.id} or d.influencer_id = ${users.id}) and d.dispute_reason is not null)`,
    flagged: sql<number>`(select count(*)::int from ${messages} m where m.sender_id = ${users.id} and m.flagged)`,
  }).from(users)
    .leftJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .leftJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(...where))
    .orderBy(desc(users.strikes), desc(users.createdAt)).limit(size + 1).offset((page - 1) * size);
  const [counts] = await db.select({
    total: sql<number>`count(*)::int`,
    blocked: sql<number>`count(*) filter (where not ${visibleUserSql()} and ${users.deletedAt} is null)::int`,
    warned: sql<number>`count(*) filter (where ${users.strikes} > 0 and ${users.deletedAt} is null)::int`,
  }).from(users);
  return { rows: rows.slice(0, size), hasMore: rows.length > size, page, counts };
}

export async function accountDetail(id: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { influencer: true, brand: true, agency: true } });
  if (!u) return null;
  const [stats] = await db.select({
    total: sql<number>`count(*)::int`,
    active: sql<number>`count(*) filter (where ${deals.status} in ('NEGOCIACAO','CONTRATO_PENDENTE','AGUARDANDO_PAGAMENTO','EM_EXECUCAO','ENTREGUE','DISPUTA'))::int`,
    done: sql<number>`count(*) filter (where ${deals.status} = 'CONCLUIDA')::int`,
    canceled: sql<number>`count(*) filter (where ${deals.status} = 'CANCELADA')::int`,
    disputes: sql<number>`count(*) filter (where ${deals.disputeReason} is not null)::int`,
  }).from(deals).where(or(eq(deals.brandId, id), eq(deals.influencerId, id)));
  const [flagged, history, recentDeals, pend] = await Promise.all([
    db.select({ id: messages.id, dealId: messages.dealId, content: messages.content, reason: messages.flagReason, createdAt: messages.createdAt })
      .from(messages).where(and(eq(messages.senderId, id), eq(messages.flagged, true))).orderBy(desc(messages.createdAt)).limit(10),
    db.select({ a: adminActions, admin: users.name }).from(adminActions).innerJoin(users, eq(users.id, adminActions.adminId))
      .where(eq(adminActions.userId, id)).orderBy(desc(adminActions.createdAt)).limit(30),
    db.select({ id: deals.id, title: deals.title, status: deals.status, amount: deals.amount, updatedAt: deals.updatedAt })
      .from(deals).where(or(eq(deals.brandId, id), eq(deals.influencerId, id))).orderBy(desc(deals.updatedAt)).limit(8),
    db.select({ n: sql<number>`count(*)::int` }).from(payouts).where(and(eq(payouts.userId, id), eq(payouts.status, "PROCESSANDO"))),
  ]);
  return { u, stats, flagged, history, recentDeals, blockers: await deletionBlockers(id), pendingPayouts: pend[0]?.n ?? 0 };
}

// ---------------- ações ----------------
async function log(admin: CurrentUser, userId: string, action: string, reason: string, until?: Date | null) {
  await db.insert(adminActions).values({ adminId: admin.id, userId, action, reason: reason.slice(0, 500), until: until ?? null });
}
async function target(admin: CurrentUser, id: string) {
  if (admin.role !== "ADMIN") throw new DealError("Apenas a equipe da Influ.");
  const u = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!u || u.deletedAt) throw new DealError("Conta não encontrada.");
  if (u.id === admin.id) throw new DealError("Você não pode moderar a própria conta.");
  if (u.role === "ADMIN") throw new DealError("Contas de administrador não são moderadas por aqui.");
  return u;
}
const need = (reason: string) => { if (reason.trim().length < 5) throw new DealError("Escreva o motivo (ele vai no aviso para a pessoa e fica no histórico)."); return reason.trim(); };

/** Advertência manual. Na 3ª, o chat fica bloqueado por um tempo (mesma regra do anti-desvio). */
export async function warn(admin: CurrentUser, id: string, reasonRaw: string) {
  const reason = need(reasonRaw); const u = await target(admin, id);
  const strikes = u.strikes + 1;
  await db.update(users).set({ strikes, ...(strikes >= MAX_STRIKES ? { chatBlockedUntil: new Date(Date.now() + CHAT_BLOCK_HOURS * 3600_000) } : {}) }).where(eq(users.id, id));
  await log(admin, id, "ADVERTENCIA", reason);
  await notify({ userId: id, kind: "CONTA", link: "/termos", title: `⚠️ Advertência da equipe Influ (${strikes} de ${MAX_STRIKES})`, body: reason,
    email: { subject: "Você recebeu uma advertência na Influ", paragraphs: [`Motivo: <b>${escapeHtml(reason)}</b>.`, `Você está com ${strikes} de ${MAX_STRIKES} advertências. Acima disso, a conta pode ser suspensa ou encerrada.`], cta: "Ler os Termos de Uso" } });
}

export async function clearWarnings(admin: CurrentUser, id: string, reasonRaw: string) {
  const reason = need(reasonRaw); await target(admin, id);
  await db.update(users).set({ strikes: 0, chatBlockedUntil: null }).where(eq(users.id, id));
  await log(admin, id, "ZERAR_ADVERTENCIAS", reason);
}

/** Suspende por N dias: não entra, some das buscas, campanhas e serviços ficam escondidos (voltam sozinhos no fim) */
export async function suspend(admin: CurrentUser, id: string, days: number, reasonRaw: string) {
  const reason = need(reasonRaw); await target(admin, id);
  if (!(days >= 1 && days <= 365)) throw new DealError("Escolha de 1 a 365 dias.");
  const until = new Date(Date.now() + days * 86400_000);
  await db.update(users).set({ status: "SUSPENSO", suspendedUntil: until, statusReason: reason, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, id));
  await log(admin, id, "SUSPENSAO", reason, until);
  await notify({ userId: id, kind: "CONTA", title: "Sua conta foi suspensa", body: reason,
    email: { subject: `Sua conta na Influ está suspensa até ${dateBR(until)}`, paragraphs: [`Motivo: <b>${escapeHtml(reason)}</b>.`, `Durante a suspensão você não consegue entrar e seu perfil não aparece. Parcerias já pagas continuam protegidas.`, `Se achar que foi um engano, responda este e-mail.`], cta: "Ver os Termos de Uso" } });
}

/** Banimento: encerra a conta pela equipe. Fecha campanhas, serviços e collabs. Parcerias em andamento são tratadas pelo admin. */
export async function ban(admin: CurrentUser, id: string, reasonRaw: string) {
  const reason = need(reasonRaw); const u = await target(admin, id);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ status: "BANIDO", suspendedUntil: null, statusReason: reason, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, id));
    const ip = await tx.query.influencerProfiles.findFirst({ where: eq(influencerProfiles.userId, id) });
    if (ip) await tx.update(offers).set({ active: false }).where(eq(offers.influencerId, ip.id));
    const bp = await tx.query.brandProfiles.findFirst({ where: eq(brandProfiles.userId, id) });
    if (bp) await tx.update(campaigns).set({ open: false }).where(eq(campaigns.brandId, bp.id));
    await tx.update(collabs).set({ open: false }).where(eq(collabs.brandId, id));
  });
  // campanhas distribuídas abertas: encerra e devolve a verba não usada para a carteira da marca
  const { closeDistributed } = await import("./distributed");
  const openDist = await db.select({ id: distributedCampaigns.id }).from(distributedCampaigns).where(and(eq(distributedCampaigns.brandId, id), eq(distributedCampaigns.open, true)));
  for (const dcRow of openDist) await closeDistributed(admin, dcRow.id).catch(() => 0);
  await log(admin, id, "BANIMENTO", reason);
  await notify({ userId: id, kind: "CONTA", title: "Sua conta foi encerrada", body: reason,
    email: { subject: "Sua conta na Influ foi encerrada", paragraphs: [`Motivo: <b>${escapeHtml(reason)}</b>.`, `Valores que você tenha a receber de parcerias concluídas continuam garantidos; a equipe vai entrar em contato.`], cta: "Ver os Termos de Uso" } });
  void u;
}

export async function reactivate(admin: CurrentUser, id: string, reasonRaw: string) {
  const reason = need(reasonRaw); await target(admin, id);
  await db.update(users).set({ status: "ATIVO", suspendedUntil: null, statusReason: null }).where(eq(users.id, id));
  await log(admin, id, "REATIVACAO", reason);
  await notify({ userId: id, kind: "CONTA", title: "Sua conta foi reativada ✅", body: "Você já pode entrar de novo. Reative seus serviços ou campanhas no seu painel." });
}

/** Excluir de vez (LGPD: apaga dados pessoais). Só sem parceria em andamento e sem saldo. */
export async function adminDelete(admin: CurrentUser, id: string, reasonRaw: string) {
  const reason = need(reasonRaw); await target(admin, id);
  const blockers = await deletionBlockers(id);
  if (blockers.length) throw new DealError(`Ainda não dá para excluir: ${blockers[0]} Use suspender ou banir.`);
  await log(admin, id, "EXCLUSAO", reason);
  await deleteAccount(id);
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
