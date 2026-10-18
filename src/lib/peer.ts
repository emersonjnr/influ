// ============================================================
// CONVERSA ENTRE CRIADORES (convite de collab)
//
// Por que NÃO é um chat aberto entre todos:
//  - marca↔marca: viraria troca de contatos de criadores para fechar por fora (a Influ perde a comissão);
//  - criador↔criador aberto: spam, golpe ("te vendo seguidores"), assédio — e há menores de idade aqui.
// A versão segura:
//  - um criador CONVIDA outro com a ideia do collab; o chat só abre se o convidado ACEITAR;
//  - limite de convites por semana (plano), níveis iguais ou vizinhos, menores de idade fora;
//  - o mesmo filtro do chat das parcerias: telefone, e-mail, @ e links são ocultados;
//  - qualquer um dos dois pode encerrar a conversa; mensagens ocultadas ficam marcadas para a moderação.
// Marca↔marca não existe de propósito.
// ============================================================
import "server-only";
import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db, peerThreads, peerMessages, users } from "@/db";
import { DealError } from "./deals";
import { scrubContact, cleanText } from "./moderation";
import { notify } from "./notify";
import { isMinor } from "./minors";
import { canInteract } from "./constants";
import { planLimits } from "./plans";
import { visibleUser } from "./visible";
import type { CurrentUser } from "./auth";

const OPEN = ["PENDENTE", "ACEITO"];

function assertCreator(u: { role: string; birthDate: string | null }, who: "você" | "o perfil") {
  if (u.role !== "INFLUENCER") throw new DealError("Conversas entre criadores são só para contas de criador.");
  if (isMinor(u)) throw new DealError(who === "você"
    ? "Por segurança, contas de menores de idade não usam conversas entre criadores. Collabs com marcas continuam liberados."
    : "Este perfil não recebe convites de conversa.");
}

export async function invite(me: CurrentUser, toId: string, topicRaw: string) {
  assertCreator(me, "você");
  if (me.id === toId) throw new DealError("Você não pode convidar a si mesmo.");
  const to = await db.query.users.findFirst({ where: and(eq(users.id, toId), visibleUser()), with: { influencer: true } });
  if (!to?.influencer) throw new DealError("Perfil não encontrado.");
  assertCreator(to, "o perfil");
  if (!canInteract(me.influencer!.tier, to.influencer.tier)) throw new DealError("Convites só para criadores do seu nível ou vizinhos.");
  const topic = cleanText(topicRaw.trim()).slice(0, 300);
  if (topic.length < 15) throw new DealError("Conte a ideia do collab em uma ou duas frases.");
  const dup = await db.query.peerThreads.findFirst({ where: and(inArray(peerThreads.status, OPEN), or(
    and(eq(peerThreads.fromUserId, me.id), eq(peerThreads.toUserId, toId)), and(eq(peerThreads.fromUserId, toId), eq(peerThreads.toUserId, me.id)))) });
  if (dup) throw new DealError(dup.status === "ACEITO" ? "Vocês já têm uma conversa aberta." : "Já existe um convite esperando resposta entre vocês.");
  const max = planLimits(me).peerInvites;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(peerThreads)
    .where(and(eq(peerThreads.fromUserId, me.id), gt(peerThreads.createdAt, new Date(Date.now() - 7 * 86400_000))));
  if (n >= max) throw new DealError(`Seu plano permite ${max} convites por semana.${max < 10 ? " No Pro são 10." : ""}`);
  const [t] = await db.insert(peerThreads).values({ fromUserId: me.id, toUserId: toId, topic }).returning();
  await notify({ userId: toId, kind: "MENSAGEM", link: `/conversas/${t.id}`, title: `${me.name} quer fazer um collab com você`, body: topic.slice(0, 120) });
  return t;
}

export async function loadThread(me: CurrentUser, id: string) {
  const t = await db.query.peerThreads.findFirst({ where: eq(peerThreads.id, id) });
  if (!t || (t.fromUserId !== me.id && t.toUserId !== me.id && me.role !== "ADMIN")) return null;
  const [from, to, msgs] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, t.fromUserId), with: { influencer: true } }),
    db.query.users.findFirst({ where: eq(users.id, t.toUserId), with: { influencer: true } }),
    db.select().from(peerMessages).where(eq(peerMessages.threadId, t.id)).orderBy(asc(peerMessages.createdAt)).limit(300),
  ]);
  return { t, from: from!, to: to!, msgs };
}

export async function answer(me: CurrentUser, id: string, accept: boolean) {
  const t = await db.query.peerThreads.findFirst({ where: eq(peerThreads.id, id) });
  if (!t || t.toUserId !== me.id) throw new DealError("Convite não encontrado.");
  if (t.status !== "PENDENTE") throw new DealError("Este convite já foi respondido.");
  await db.update(peerThreads).set({ status: accept ? "ACEITO" : "RECUSADO" }).where(eq(peerThreads.id, id));
  await notify({ userId: t.fromUserId, kind: "MENSAGEM", link: `/conversas/${t.id}`,
    title: accept ? `${me.name} aceitou seu convite de collab 🎉` : `${me.name} recusou o convite por agora`, body: accept ? "A conversa está aberta." : "Sem problemas: tente outra ideia mais pra frente." });
}

export async function close(me: CurrentUser, id: string) {
  const t = await db.query.peerThreads.findFirst({ where: eq(peerThreads.id, id) });
  if (!t || (t.fromUserId !== me.id && t.toUserId !== me.id)) throw new DealError("Conversa não encontrada.");
  await db.update(peerThreads).set({ status: "ENCERRADO" }).where(eq(peerThreads.id, id));
}

export async function send(me: CurrentUser, id: string, text: string) {
  const t = await db.query.peerThreads.findFirst({ where: eq(peerThreads.id, id) });
  if (!t || (t.fromUserId !== me.id && t.toUserId !== me.id)) throw new DealError("Conversa não encontrada.");
  if (t.status !== "ACEITO") throw new DealError(t.status === "PENDENTE" ? "A conversa abre quando o convite for aceito." : "Esta conversa foi encerrada.");
  if (me.chatBlockedUntil && me.chatBlockedUntil > new Date()) throw new DealError("Seu chat está temporariamente bloqueado por advertências.");
  const raw = text.trim().slice(0, 1000);
  if (!raw) throw new DealError("Mensagem vazia.");
  const scrub = scrubContact(raw);
  await db.insert(peerMessages).values({ threadId: id, senderId: me.id, content: scrub.text, flagged: scrub.masked });
  const other = t.fromUserId === me.id ? t.toUserId : t.fromUserId;
  await notify({ userId: other, kind: "MENSAGEM", link: `/conversas/${id}`, group: true, title: `${me.name} (collab)`, body: scrub.text.slice(0, 80) });
  return scrub.masked;
}

export async function myThreads(me: CurrentUser) {
  const rows = await db.select().from(peerThreads)
    .where(or(eq(peerThreads.fromUserId, me.id), eq(peerThreads.toUserId, me.id))).orderBy(desc(peerThreads.createdAt)).limit(50);
  const ids = [...new Set(rows.flatMap((r) => [r.fromUserId, r.toUserId]))];
  const people = ids.length ? await db.query.users.findMany({ where: inArray(users.id, ids), columns: { id: true, name: true, avatarUrl: true } }) : [];
  const map = new Map(people.map((p) => [p.id, p]));
  return rows.map((r) => ({ ...r, other: map.get(r.fromUserId === me.id ? r.toUserId : r.fromUserId)!, incoming: r.toUserId === me.id }));
}
