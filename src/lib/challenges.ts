// ============================================================
// 🏆 DESAFIOS ABERTOS
// A marca lança um desafio ("poste um story com o nosso produto marcando @marca").
// Qualquer criador participa, inclusive os 🌱 Sementes: posta e envia o link.
// Sem contrato e sem pagamento. A marca escolhe os destaques (prêmio opcional: cupom, produto, repost),
// que ganham selo no perfil. Para a marca: alcance quase de graça. Para o criador: ser notado.
// ============================================================
import "server-only";
import { and, desc, eq, gt, gte, sql } from "drizzle-orm";
import { db, challenges, challengeEntries, users, brandProfiles, influencerProfiles } from "@/db";
import { DealError } from "./deals";
import { cleanText } from "./moderation";
import { notify } from "./notify";
import { safeHttpUrl } from "./security";
import { visibleUser } from "./visible";
import { isPro } from "./plans";
import { PLATFORMS } from "./constants";
import type { CurrentUser } from "./auth";

export const CHALLENGE_LIMITS = { openFree: 2, openPro: 10, entriesPerWeek: 3, minDays: 3, maxDays: 60 };

export async function createChallenge(me: CurrentUser, f: { title: string; description: string; rules: string; prize: string; platforms: string[]; days: number; imageUrl: string | null }) {
  if (me.role !== "BRAND" || !me.brand) throw new DealError("Só marcas lançam desafios.");
  const title = cleanText(f.title.trim()).slice(0, 90);
  const rules = cleanText(f.rules.trim()).slice(0, 800);
  if (title.length < 4) throw new DealError("Dê um nome ao desafio.");
  if (rules.length < 10) throw new DealError("Explique o que o criador precisa postar.");
  const max = isPro(me) ? CHALLENGE_LIMITS.openPro : CHALLENGE_LIMITS.openFree;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(challenges)
    .where(and(eq(challenges.brandId, me.id), eq(challenges.open, true), gt(challenges.endsAt, new Date())));
  if (n >= max) throw new DealError(`Seu plano deixa ${max} desafios abertos ao mesmo tempo. Encerre um${isPro(me) ? "" : " ou assine o Pro"}.`);
  const days = Math.max(CHALLENGE_LIMITS.minDays, Math.min(CHALLENGE_LIMITS.maxDays, Math.round(f.days) || 14));
  const [c] = await db.insert(challenges).values({
    brandId: me.id, title, rules, description: cleanText(f.description.trim()).slice(0, 1000), prize: cleanText(f.prize.trim()).slice(0, 160) || null,
    platforms: f.platforms.filter((p) => (PLATFORMS as readonly string[]).includes(p)), imageUrl: f.imageUrl,
    endsAt: new Date(Date.now() + days * 86400_000),
  }).returning();
  return c;
}

const live = () => and(eq(challenges.open, true), gt(challenges.endsAt, new Date()));

/** Desafios no ar (vitrine), com a marca e o número de participantes */
export async function listOpenChallenges(limit = 24, brandId?: string) {
  return db.select({
    c: challenges, company: brandProfiles.companyName, brandAvatar: users.avatarUrl, brandCity: users.city, brandState: users.state,
    entries: sql<number>`(select count(*)::int from ${challengeEntries} e where e.challenge_id = ${challenges.id})`,
  }).from(challenges).innerJoin(users, eq(users.id, challenges.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(live(), visibleUser(), brandId ? eq(challenges.brandId, brandId) : undefined)).orderBy(desc(challenges.createdAt)).limit(limit);
}
export type ChallengeRow = Awaited<ReturnType<typeof listOpenChallenges>>[number];

export async function brandChallenges(brandId: string) {
  return db.select({ c: challenges, entries: sql<number>`(select count(*)::int from ${challengeEntries} e where e.challenge_id = ${challenges.id})` })
    .from(challenges).where(eq(challenges.brandId, brandId)).orderBy(desc(challenges.createdAt)).limit(50);
}

export async function getChallenge(id: string) {
  const [row] = await db.select({ c: challenges, company: brandProfiles.companyName, brandAvatar: users.avatarUrl })
    .from(challenges).innerJoin(users, eq(users.id, challenges.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id)).where(eq(challenges.id, id));
  if (!row) return null;
  const entries = await db.select({ e: challengeEntries, name: users.name, avatarUrl: users.avatarUrl, handle: influencerProfiles.handle, seed: influencerProfiles.seed, followers: influencerProfiles.followers })
    .from(challengeEntries).innerJoin(users, eq(users.id, challengeEntries.userId)).leftJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .where(eq(challengeEntries.challengeId, id)).orderBy(desc(challengeEntries.createdAt)).limit(300);
  return { ...row, entries, live: row.c.open && row.c.endsAt > new Date() };
}

export async function enterChallenge(me: CurrentUser, id: string, urlRaw: string, note: string) {
  if (me.role !== "INFLUENCER" || !me.influencer) throw new DealError("Só criadores participam dos desafios.");
  const c = await db.query.challenges.findFirst({ where: eq(challenges.id, id) });
  if (!c || !c.open || c.endsAt <= new Date()) throw new DealError("Este desafio já encerrou.");
  const url = safeHttpUrl(urlRaw);
  if (!url) throw new DealError("Cole o link da sua publicação (começando com https://).");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(challengeEntries)
    .where(and(eq(challengeEntries.userId, me.id), gte(challengeEntries.createdAt, new Date(Date.now() - 7 * 86400_000))));
  if (n >= CHALLENGE_LIMITS.entriesPerWeek) throw new DealError(`Você já participou de ${CHALLENGE_LIMITS.entriesPerWeek} desafios nesta semana. Volte em alguns dias!`);
  const [e] = await db.insert(challengeEntries).values({ challengeId: id, userId: me.id, url, note: cleanText(note.trim()).slice(0, 300) || null })
    .onConflictDoNothing().returning();
  if (!e) throw new DealError("Você já participou deste desafio.");
  await notify({ userId: c.brandId, kind: "PROPOSTA", group: true, link: `/desafios/${id}`, title: `Novas participações no desafio "${c.title}"`, body: `${me.name} postou.` });
  return e;
}

export async function reviewEntry(me: CurrentUser, entryId: string, status: "DESTAQUE" | "RECUSADO" | "ENVIADO") {
  const [row] = await db.select({ e: challengeEntries, c: challenges }).from(challengeEntries).innerJoin(challenges, eq(challenges.id, challengeEntries.challengeId)).where(eq(challengeEntries.id, entryId));
  if (!row || (row.c.brandId !== me.id && me.role !== "ADMIN")) throw new DealError("Participação não encontrada.");
  await db.update(challengeEntries).set({ status }).where(eq(challengeEntries.id, entryId));
  if (status === "DESTAQUE") await notify({ userId: row.e.userId, kind: "AVALIACAO", link: `/desafios/${row.c.id}`, title: `🏆 Você é destaque no desafio "${row.c.title}"!`,
    body: row.c.prize ? `Prêmio: ${row.c.prize}. A marca vai falar com você pelo app.` : "O selo de destaque já aparece no seu perfil." });
}

export async function closeChallenge(me: CurrentUser, id: string) {
  const c = await db.query.challenges.findFirst({ where: eq(challenges.id, id) });
  if (!c || (c.brandId !== me.id && me.role !== "ADMIN")) throw new DealError("Desafio não encontrado.");
  await db.update(challenges).set({ open: false }).where(eq(challenges.id, id));
}

/** Participações do criador (para o painel) e destaques (selo no perfil) */
export async function myEntries(userId: string) {
  return db.select({ e: challengeEntries, title: challenges.title, company: brandProfiles.companyName, endsAt: challenges.endsAt, prize: challenges.prize })
    .from(challengeEntries).innerJoin(challenges, eq(challenges.id, challengeEntries.challengeId)).innerJoin(brandProfiles, eq(brandProfiles.userId, challenges.brandId))
    .where(eq(challengeEntries.userId, userId)).orderBy(desc(challengeEntries.createdAt)).limit(20);
}
export async function highlights(userId: string) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(challengeEntries).where(and(eq(challengeEntries.userId, userId), eq(challengeEntries.status, "DESTAQUE")));
  return n;
}
