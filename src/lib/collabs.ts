// ============================================================
// COLLAB EM GRUPO: a marca abre uma ação com N vagas (ex.: inauguração com 4 criadores).
//
// Cada participante tem o PRÓPRIO contrato, depósito, entrega e pagamento
// (reaproveita todo o fluxo de parceria). Se um sumir, os outros recebem normalmente.
// Por cima, há um CHAT DO GRUPO para combinar data, roteiro, hashtag e horário.
// ============================================================
import { visibleUser } from "./visible";
import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, collabs, collabMessages, deals, users, influencerProfiles, brandProfiles } from "@/db";
import { DealError, createDeal } from "./deals";
import { cleanText, scrubContact } from "./moderation";
import { notify } from "./notify";
import { TIERS, TIER_INFO, visibleTiers } from "./constants";
import type { CurrentUser } from "./auth";
import type { Tier } from "@/db/schema";

const ACTIVE = sql`${deals.status} <> 'CANCELADA'`;

export async function createCollab(me: CurrentUser, f: { title: string; description: string; deliverables: string; platform: string; amountPerSlot: number; slots: number; eventDate: Date | null; local: boolean }) {
  if (!me.brand) throw new DealError("Apenas marcas criam collabs.");
  if (f.title.trim().length < 4 || f.deliverables.trim().length < 5) throw new DealError("Preencha título e entregas.");
  if (!(f.slots >= 2 && f.slots <= 20)) throw new DealError("Uma collab tem de 2 a 20 vagas.");
  if (f.amountPerSlot < 1000) throw new DealError("Valor mínimo de R$ 10 por vaga.");
  const [c] = await db.insert(collabs).values({
    brandId: me.id, title: cleanText(f.title.trim()), description: cleanText(f.description.trim()), deliverables: cleanText(f.deliverables.trim()),
    platform: f.platform, amountPerSlot: f.amountPerSlot, slots: f.slots, tier: me.brand.tier, eventDate: f.eventDate,
    city: f.local ? me.city : null, state: f.local ? me.state : null,
  }).returning();
  return c;
}

export async function getCollab(id: string) {
  const c = await db.query.collabs.findFirst({ where: eq(collabs.id, id), with: { brand: { with: { brand: true } } } });
  if (!c) return null;
  const members = await db.select({
    dealId: deals.id, status: deals.status, influencerId: users.id, name: users.name, avatarUrl: users.avatarUrl, city: users.city, state: users.state,
    handle: influencerProfiles.handle, tier: influencerProfiles.tier, followers: influencerProfiles.followers, rating: influencerProfiles.rating,
    reach: deals.metricsReach, contracted: sql<boolean>`${deals.contractHash} is not null`,
  }).from(deals).innerJoin(users, eq(users.id, deals.influencerId)).innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .where(and(eq(deals.collabId, id), ACTIVE)).orderBy(asc(deals.createdAt));
  const filled = members.filter((m) => m.contracted).length;
  return { ...c, members, filled, full: filled >= c.slots };
}
export type CollabFull = NonNullable<Awaited<ReturnType<typeof getCollab>>>;

/** Quem pode ver o grupo: a marca, os participantes (proposta ativa) e o admin */
export function canSeeGroup(c: CollabFull, me: CurrentUser) {
  return me.role === "ADMIN" || c.brandId === me.id || c.members.some((m) => m.influencerId === me.id);
}

export async function applyToCollab(me: CurrentUser, collabId: string, message: string) {
  if (me.role !== "INFLUENCER" || !me.influencer) throw new DealError("Apenas influenciadores entram em collabs.");
  const c = await getCollab(collabId);
  if (!c || !c.open) throw new DealError("Collab encerrada.");
  if (c.full) throw new DealError("Todas as vagas já foram preenchidas.");
  if (c.members.some((m) => m.influencerId === me.id)) throw new DealError("Você já está nesta collab.");
  const { assertNotSeed } = await import("./seed-level");
  assertNotSeed(me.influencer, true);
  // vagas em grupo: a marca chama criadores do nível dela para baixo
  if (TIERS.indexOf(me.influencer.tier) > TIERS.indexOf(c.tier)) throw new DealError(`Este evento é para criadores até o nível ${TIER_INFO[c.tier].label}.`);
  // cada vaga vira uma parceria normal (contrato, depósito e pagamento individuais)
  const deal = await createDeal({
    me, otherUserId: c.brandId, collabId: c.id, title: `${c.title} (collab)`, platform: c.platform, amount: c.amountPerSlot,
    deliverables: `${c.deliverables}\n- Participação na collab em grupo "${c.title}"${c.eventDate ? ` no dia ${c.eventDate.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}`,
    deadline: c.eventDate ? new Date(c.eventDate.getTime() + 3 * 86400_000) : null, message,
  });
  return deal;
}

export async function sendCollabMessage(me: CurrentUser, collabId: string, text: string) {
  const c = await getCollab(collabId);
  if (!c || !canSeeGroup(c, me) || me.role === "ADMIN") throw new DealError("Só a marca e os participantes escrevem no grupo.");
  const raw = text.trim().slice(0, 1000);
  if (!raw) throw new DealError("Mensagem vazia.");
  const scrub = scrubContact(raw); // a mesma proteção do chat: nada de telefone/e-mail no grupo
  await db.insert(collabMessages).values({ collabId, senderId: me.id, content: scrub.text });
  const others = [c.brandId, ...c.members.map((m) => m.influencerId)].filter((id) => id !== me.id);
  for (const id of others) await notify({ userId: id, kind: "MENSAGEM", link: `/collabs/${c.id}`, group: true, title: `Grupo "${c.title}"`, body: `${me.brand?.companyName ?? me.name}: ${scrub.text.slice(0, 80)}` });
  return scrub.masked;
}

export async function collabMessagesOf(collabId: string) {
  return db.select({ id: collabMessages.id, content: collabMessages.content, createdAt: collabMessages.createdAt, senderId: collabMessages.senderId, name: users.name, avatarUrl: users.avatarUrl, company: brandProfiles.companyName })
    .from(collabMessages).innerJoin(users, eq(users.id, collabMessages.senderId)).leftJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(eq(collabMessages.collabId, collabId)).orderBy(asc(collabMessages.createdAt)).limit(200);
}

export async function closeCollab(me: CurrentUser, collabId: string) {
  const [c] = await db.select().from(collabs).where(eq(collabs.id, collabId));
  if (!c || c.brandId !== me.id) throw new DealError("Apenas a marca encerra a collab.");
  await db.update(collabs).set({ open: !c.open }).where(eq(collabs.id, c.id));
}

/** Collabs abertas para a vitrine (níveis compatíveis), com vagas restantes */
/** creator=true: o criador só vê eventos de marcas do nível dele ou acima (a marca chama do nível dela para baixo) */
export async function listOpenCollabs(viewerTier: Tier | null, limit = 12, brandId?: string, creator = false) {
  const rows = await db.select({
    c: collabs, company: brandProfiles.companyName, avatar: users.avatarUrl, brandCity: users.city,
    taken: sql<number>`(select count(*)::int from ${deals} where ${deals.collabId} = ${collabs.id} and ${deals.contractHash} is not null and ${deals.status} <> 'CANCELADA')`,
  }).from(collabs).innerJoin(users, eq(users.id, collabs.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(eq(collabs.open, true), visibleUser(), viewerTier ? inArray(collabs.tier, creator ? TIERS.slice(TIERS.indexOf(viewerTier)) : visibleTiers(viewerTier)) : undefined, brandId ? eq(collabs.brandId, brandId) : undefined))
    .orderBy(desc(collabs.createdAt)).limit(limit);
  return rows.map((r) => ({ ...r.c, company: r.company, avatar: r.avatar, city: r.c.city ?? r.brandCity, left: Math.max(0, r.c.slots - r.taken) })).filter((r) => r.left > 0);
}
export type CollabItem = Awaited<ReturnType<typeof listOpenCollabs>>[number];

/** "Acontecendo na Influ": marcas que fecharam parcerias nos últimos 7 dias (resumo compacto para o feed) */
export async function recentActivity(limit = 6) {
  return db.select({
    brandUserId: deals.brandId, company: brandProfiles.companyName, avatar: users.avatarUrl, city: users.city,
    n: sql<number>`count(*)::int`, collab: sql<string | null>`max(${collabs.title})`,
  }).from(deals).innerJoin(users, eq(users.id, deals.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .leftJoin(collabs, eq(collabs.id, deals.collabId))
    .where(and(sql`${deals.contractHash} is not null`, ne(deals.status, "CANCELADA"), sql`${deals.createdAt} > now() - interval '7 days'`))
    .groupBy(deals.brandId, brandProfiles.companyName, users.avatarUrl, users.city).orderBy(sql`count(*) desc`).limit(limit);
}
