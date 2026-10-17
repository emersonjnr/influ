// ============================================================
// Agências: uma conta que gerencia vários influenciadores.
//
// Dois jeitos de entrar no time (sempre com o "sim" das duas partes):
//  1. A agência convida pelo e-mail → o influenciador aceita.
//  2. O influenciador digita o CÓDIGO da agência → entra direto
//     (a agência consentiu ao divulgar o código).
//
// O que a agência pode: ver o desempenho do time, acompanhar as conversas
// e parcerias (só leitura) e receber os avisos importantes.
// O que ela NÃO pode (por enquanto): negociar ou assinar no lugar do
// influenciador. Isso exige a divisão do pagamento entre agência e
// influenciador, que entra junto com o pagamento real.
// ============================================================
import "server-only";
import { randomBytes } from "crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, users, agencyProfiles, agencyMembers, deals, transactions, influencerProfiles } from "@/db";
import { DealError } from "./deals";
import { notify } from "./notify";
import { esc } from "./email";
import type { CurrentUser } from "./auth";

const ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O e 1/I para não confundir
export function newInviteCode() {
  const b = randomBytes(6);
  return "AG-" + Array.from(b, (x) => ALNUM[x % ALNUM.length]).join("");
}

/** Vínculo atual (ativo ou pendente) do influenciador, com o nome da agência */
export async function membershipOf(influencerId: string) {
  const [m] = await db.select({
    id: agencyMembers.id, status: agencyMembers.status, invitedBy: agencyMembers.invitedBy, agencyId: agencyMembers.agencyId,
    agencyName: agencyProfiles.agencyName, acceptedAt: agencyMembers.acceptedAt,
  }).from(agencyMembers)
    .innerJoin(agencyProfiles, eq(agencyProfiles.userId, agencyMembers.agencyId))
    .where(and(eq(agencyMembers.influencerId, influencerId), ne(agencyMembers.status, "ENCERRADO")))
    .orderBy(desc(agencyMembers.createdAt)).limit(1);
  return m ?? null;
}

export async function managesInfluencer(agencyId: string, influencerId: string) {
  const [m] = await db.select({ id: agencyMembers.id }).from(agencyMembers).where(and(
    eq(agencyMembers.agencyId, agencyId), eq(agencyMembers.influencerId, influencerId), eq(agencyMembers.status, "ATIVO"),
  ));
  return !!m;
}

function assertAgency(me: CurrentUser) {
  if (me.role !== "AGENCY" || !me.agency) throw new DealError("Apenas agências.");
  return me.agency;
}

// ---------------- convites ----------------
export async function inviteByEmail(me: CurrentUser, emailRaw: string) {
  const agency = assertAgency(me);
  const email = emailRaw.trim().toLowerCase();
  const [inf] = await db.select({ id: users.id, role: users.role, name: users.name }).from(users).where(eq(users.email, email));
  if (!inf) throw new DealError(`Não encontramos uma conta com ${email}. Peça para a pessoa se cadastrar e usar o código ${agency.inviteCode}.`);
  if (inf.role !== "INFLUENCER") throw new DealError("Esse e-mail não é de um influenciador.");
  const current = await membershipOf(inf.id);
  if (current) {
    throw new DealError(current.agencyId === me.id
      ? (current.status === "ATIVO" ? `${inf.name} já faz parte do seu time.` : "O convite já foi enviado e está aguardando resposta.")
      : `${inf.name} já é gerenciado por outra agência.`);
  }
  const [m] = await db.insert(agencyMembers).values({ agencyId: me.id, influencerId: inf.id, invitedBy: "AGENCIA" }).returning();
  await notify({
    userId: inf.id, kind: "CONTA", link: "/perfil/agencia",
    title: `${agency.agencyName} convidou você para o time`, body: "Aceite para a agência acompanhar suas parcerias.",
    email: {
      subject: `${agency.agencyName} quer gerenciar sua carreira na Influ`,
      paragraphs: [`A agência <b>${esc(agency.agencyName)}</b> convidou você para fazer parte do time dela na Influ.`,
        "Se aceitar, a agência passa a ver seu desempenho e acompanhar suas parcerias. Você continua no controle: negocia, assina e recebe normalmente, e pode sair quando quiser."],
      cta: "Ver o convite",
    },
  });
  return m;
}

export async function joinByCode(me: CurrentUser, codeRaw: string) {
  if (me.role !== "INFLUENCER") throw new DealError("Apenas influenciadores entram em agências.");
  const code = codeRaw.trim().toUpperCase();
  const [ag] = await db.select().from(agencyProfiles).where(eq(agencyProfiles.inviteCode, code));
  if (!ag) throw new DealError("Código não encontrado. Confira com a sua agência.");
  const current = await membershipOf(me.id);
  if (current?.status === "ATIVO") throw new DealError(`Você já é gerenciado por ${current.agencyName}. Saia de lá antes de entrar em outra.`);
  if (current) await db.update(agencyMembers).set({ status: "ENCERRADO", endedAt: new Date() }).where(eq(agencyMembers.id, current.id)); // descarta convite pendente
  await db.insert(agencyMembers).values({ agencyId: ag.userId, influencerId: me.id, invitedBy: "INFLUENCER", status: "ATIVO", acceptedAt: new Date() });
  await notify({ userId: ag.userId, kind: "SEGUIDOR", link: "/agencia", title: `${me.name} entrou no seu time`, body: "Entrou usando o código da agência." });
  return ag;
}

export async function respondInvite(me: CurrentUser, memberId: string, accept: boolean) {
  const [m] = await db.select().from(agencyMembers).where(and(eq(agencyMembers.id, memberId), eq(agencyMembers.influencerId, me.id), eq(agencyMembers.status, "PENDENTE")));
  if (!m) throw new DealError("Convite não encontrado.");
  await db.update(agencyMembers).set(accept ? { status: "ATIVO", acceptedAt: new Date() } : { status: "ENCERRADO", endedAt: new Date() }).where(eq(agencyMembers.id, m.id));
  await notify({ userId: m.agencyId, kind: accept ? "SEGUIDOR" : "CANCELADA", link: "/agencia",
    title: accept ? `${me.name} aceitou entrar no seu time 🎉` : `${me.name} recusou o convite`, body: "" });
}

/** Sair (influenciador) ou remover (agência) */
export async function endMembership(me: CurrentUser, memberId: string) {
  const [m] = await db.select().from(agencyMembers).where(and(eq(agencyMembers.id, memberId), ne(agencyMembers.status, "ENCERRADO")));
  if (!m || (m.influencerId !== me.id && m.agencyId !== me.id)) throw new DealError("Vínculo não encontrado.");
  await db.update(agencyMembers).set({ status: "ENCERRADO", endedAt: new Date() }).where(eq(agencyMembers.id, m.id));
  const byInfluencer = m.influencerId === me.id;
  await notify({
    userId: byInfluencer ? m.agencyId : m.influencerId, kind: "CANCELADA", link: byInfluencer ? "/agencia" : "/perfil/agencia",
    title: byInfluencer ? `${me.name} saiu do seu time` : "A agência encerrou o vínculo com você", body: "",
  });
}

/** Avisa a agência quando algo importante acontece com alguém do time (sem e-mail, para não lotar a caixa) */
export async function notifyAgencyOf(influencerId: string, n: { title: string; body?: string; link?: string; dealId?: string | null }) {
  try {
    const m = await membershipOf(influencerId);
    if (m?.status === "ATIVO") await notify({ userId: m.agencyId, kind: "PROPOSTA", ...n });
  } catch (e) { console.error("[agency]", e); }
}

// ---------------- painel da agência ----------------
export async function agencyDashboard(agencyId: string) {
  const members = await db.select({
    memberId: agencyMembers.id, status: agencyMembers.status, since: agencyMembers.acceptedAt, invitedAt: agencyMembers.createdAt,
    canNegotiate: agencyMembers.canNegotiate, canSign: agencyMembers.canSign, splitPct: agencyMembers.splitPct,
    proposedPct: agencyMembers.proposedPct, proposedBy: agencyMembers.proposedBy,
    userId: users.id, name: users.name, avatarUrl: users.avatarUrl, city: users.city, state: users.state, email: users.email,
    handle: influencerProfiles.handle, tier: influencerProfiles.tier, followers: influencerProfiles.followers,
    rating: influencerProfiles.rating, reviews: influencerProfiles.reviewsCount, views: influencerProfiles.profileViews,
    niches: influencerProfiles.niches, priceFrom: influencerProfiles.priceFrom,
  }).from(agencyMembers)
    .innerJoin(users, eq(users.id, agencyMembers.influencerId))
    .innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .where(and(eq(agencyMembers.agencyId, agencyId), ne(agencyMembers.status, "ENCERRADO")))
    .orderBy(desc(influencerProfiles.followers));

  const ids = members.filter((m) => m.status === "ATIVO").map((m) => m.userId);
  if (!ids.length) return { members: members.map((m) => ({ ...m, stats: null })), totals: null, recent: [] };

  // números por influenciador (uma consulta para o time todo)
  const stats = await db.select({
    id: deals.influencerId,
    active: sql<number>`count(*) filter (where ${deals.status} in ('NEGOCIACAO','CONTRATO_PENDENTE','AGUARDANDO_PAGAMENTO','EM_EXECUCAO','ENTREGUE'))::int`,
    done90: sql<number>`count(*) filter (where ${deals.status} = 'CONCLUIDA' and ${deals.completedAt} > now() - interval '90 days')::int`,
    gmv: sql<number>`coalesce(sum(${deals.amount}) filter (where ${deals.status} = 'CONCLUIDA'), 0)::int`,
    proposals: sql<number>`count(*) filter (where ${deals.createdById} <> ${deals.influencerId})::int`,
    // nomes escritos por extenso de propósito: dentro da subconsulta, "id" sozinho seria o id da MENSAGEM
    answered: sql<number>`count(*) filter (where "deals"."created_by_id" <> "deals"."influencer_id" and exists (select 1 from "messages" m where m.deal_id = "deals"."id" and m.sender_id = "deals"."influencer_id" and not m.is_system))::int`,
    onTime: sql<number>`count(*) filter (where ${deals.deliveredAt} is not null and (${deals.deadline} is null or ${deals.deliveredAt} <= ${deals.deadline}))::int`,
    delivered: sql<number>`count(*) filter (where ${deals.deliveredAt} is not null)::int`,
  }).from(deals).where(inArray(deals.influencerId, ids)).groupBy(deals.influencerId);
  const earn = await db.select({
    id: transactions.userId,
    earned90: sql<number>`coalesce(sum(${transactions.amount}) filter (where ${transactions.createdAt} > now() - interval '90 days'), 0)::int`,
  }).from(transactions).where(and(inArray(transactions.userId, ids), eq(transactions.type, "LIBERACAO"))).groupBy(transactions.userId);

  const byId = new Map(stats.map((s) => [s.id, s]));
  const earnById = new Map(earn.map((e) => [e.id, e.earned90]));
  const rows = members.map((m) => {
    if (m.status !== "ATIVO") return { ...m, stats: null };
    const s = byId.get(m.userId);
    return {
      ...m,
      stats: {
        active: s?.active ?? 0, done90: s?.done90 ?? 0, gmv: s?.gmv ?? 0, earned90: earnById.get(m.userId) ?? 0,
        responseRate: s?.proposals ? Math.round((s.answered / s.proposals) * 100) : null,
        onTimeRate: s?.delivered ? Math.round((s.onTime / s.delivered) * 100) : null,
      },
    };
  });
  const act = rows.filter((r) => r.stats);
  const totals = {
    members: act.length, followers: act.reduce((a, r) => a + r.followers, 0),
    active: act.reduce((a, r) => a + r.stats!.active, 0), done90: act.reduce((a, r) => a + r.stats!.done90, 0),
    earned90: act.reduce((a, r) => a + r.stats!.earned90, 0), gmv: act.reduce((a, r) => a + r.stats!.gmv, 0),
  };
  const recent = await db.query.deals.findMany({
    where: inArray(deals.influencerId, ids), orderBy: desc(deals.updatedAt), limit: 10,
    with: { influencer: { columns: { id: true, name: true } }, brand: { columns: { id: true, name: true }, with: { brand: { columns: { companyName: true } } } } },
  });
  return { members: rows, totals, recent };
}

// ============================================================
// AGÊNCIA NEGOCIANDO EM NOME DO INFLUENCIADOR
//
// O influenciador liga (e desliga quando quiser) duas permissões:
//   • negociar: conversar, propor/aceitar valores, gerar contrato, cancelar, enviar a entrega
//   • assinar: assinar o contrato por ele
// Toda ação fica registrada com o nome da agência ("Vibe Talentos (por Lari)"),
// e o influenciador continua vendo tudo e recebe aviso a cada passo.
// ============================================================
export type Actor = CurrentUser & { actorId?: string; actorAgencyName?: string; canSign?: boolean };

/** Vínculo ATIVO completo (permissões + divisão) de um influenciador */
export async function activeLink(influencerId: string) {
  const [m] = await db.select({
    id: agencyMembers.id, agencyId: agencyMembers.agencyId, agencyName: agencyProfiles.agencyName,
    canNegotiate: agencyMembers.canNegotiate, canSign: agencyMembers.canSign,
    splitPct: agencyMembers.splitPct, proposedPct: agencyMembers.proposedPct, proposedBy: agencyMembers.proposedBy,
    splitAgreedAt: agencyMembers.splitAgreedAt,
  }).from(agencyMembers).innerJoin(agencyProfiles, eq(agencyProfiles.userId, agencyMembers.agencyId))
    .where(and(eq(agencyMembers.influencerId, influencerId), eq(agencyMembers.status, "ATIVO")));
  return m ?? null;
}

/**
 * Monta o "ator" que a agência usa para agir na parceria: é o próprio influenciador
 * (as regras do contrato continuam valendo para ele), mas com a agência registrada como autora.
 */
export async function actAs(agency: CurrentUser, influencerId: string, need: "negotiate" | "sign"): Promise<Actor> {
  const link = await activeLink(influencerId);
  if (!link || link.agencyId !== agency.id) throw new DealError("Essa pessoa não faz parte do seu time.");
  if (!link.canNegotiate) throw new DealError("O influenciador ainda não liberou a agência para negociar por ele.");
  if (need === "sign" && !link.canSign) throw new DealError("O influenciador não liberou a agência para assinar contratos. Ele precisa assinar pelo app.");
  const inf = await db.query.users.findFirst({ where: eq(users.id, influencerId), with: { influencer: true, brand: true, agency: true } });
  if (!inf) throw new DealError("Influenciador não encontrado.");
  return { ...inf, name: `${link.agencyName} (por ${inf.name})`, actorId: agency.id, actorAgencyName: link.agencyName, canSign: link.canSign };
}

export async function setPermissions(me: CurrentUser, perms: { canNegotiate: boolean; canSign: boolean }) {
  const link = await activeLink(me.id);
  if (!link) throw new DealError("Você não está em uma agência.");
  const canSign = perms.canNegotiate && perms.canSign; // assinar exige poder negociar
  await db.update(agencyMembers).set({ canNegotiate: perms.canNegotiate, canSign }).where(eq(agencyMembers.id, link.id));
  if (perms.canNegotiate !== link.canNegotiate || canSign !== link.canSign) {
    await notify({
      userId: link.agencyId, kind: "CONTA", link: "/agencia",
      title: perms.canNegotiate ? `${me.name} liberou você para negociar${canSign ? " e assinar" : ""} por ele` : `${me.name} retirou a permissão de negociar`,
      body: perms.canNegotiate ? "As parcerias dele agora têm os botões de ação para a agência." : "Você continua acompanhando, só para leitura.",
    });
  }
}

// ---------------- divisão do valor (só vale com o "sim" dos dois lados) ----------------
export const MAX_AGENCY_PCT = 50;

export async function proposeSplit(me: CurrentUser, memberId: string, pctRaw: number) {
  const pct = Math.round(pctRaw);
  if (!(pct >= 0 && pct <= MAX_AGENCY_PCT)) throw new DealError(`A agência pode ficar com 0% a ${MAX_AGENCY_PCT}% do valor.`);
  const [m] = await db.select().from(agencyMembers).where(and(eq(agencyMembers.id, memberId), eq(agencyMembers.status, "ATIVO")));
  if (!m || (m.agencyId !== me.id && m.influencerId !== me.id)) throw new DealError("Vínculo não encontrado.");
  const byAgency = m.agencyId === me.id;
  await db.update(agencyMembers).set({ proposedPct: pct, proposedBy: byAgency ? "AGENCIA" : "INFLUENCER" }).where(eq(agencyMembers.id, m.id));
  await notify({
    userId: byAgency ? m.influencerId : m.agencyId, kind: "CONTRATO", link: byAgency ? "/perfil/agencia" : "/agencia",
    title: `${me.agency?.agencyName ?? me.name} propôs: agência fica com ${pct}% de cada parceria`, body: "Só passa a valer se você aceitar.",
    email: {
      subject: `Proposta de divisão: ${pct}% para a agência`,
      paragraphs: [`<b>${esc(me.agency?.agencyName ?? me.name)}</b> propôs que a agência fique com <b>${pct}%</b> do valor de cada parceria.`,
        "A divisão só passa a valer depois que vocês dois concordarem, e vale para os contratos gerados a partir daí."],
      cta: "Ver e responder",
    },
  });
}

export async function answerSplit(me: CurrentUser, memberId: string, accept: boolean) {
  const [m] = await db.select().from(agencyMembers).where(and(eq(agencyMembers.id, memberId), eq(agencyMembers.status, "ATIVO")));
  if (!m || m.proposedPct === null) throw new DealError("Não há proposta de divisão em aberto.");
  const iAmAgency = m.agencyId === me.id, iAmInfluencer = m.influencerId === me.id;
  if (!iAmAgency && !iAmInfluencer) throw new DealError("Vínculo não encontrado.");
  if ((m.proposedBy === "AGENCIA" && iAmAgency) || (m.proposedBy === "INFLUENCER" && iAmInfluencer)) throw new DealError("Aguarde a resposta da outra parte.");
  await db.update(agencyMembers).set(accept
    ? { splitPct: m.proposedPct, splitAgreedAt: new Date(), proposedPct: null, proposedBy: null }
    : { proposedPct: null, proposedBy: null }).where(eq(agencyMembers.id, m.id));
  await notify({
    userId: iAmAgency ? m.influencerId : m.agencyId, kind: "CONTRATO", link: iAmAgency ? "/perfil/agencia" : "/agencia",
    title: accept ? `Divisão combinada: ${m.proposedPct}% para a agência` : "A proposta de divisão foi recusada", body: "",
  });
}

/** Avisa o influenciador do que a agência fez na parceria dele (ele sempre fica sabendo) */
export async function tellInfluencer(actor: Actor, deal: { id: string; title: string; influencerId: string }, what: string) {
  if (!actor.actorId) return;
  await notify({ userId: deal.influencerId, kind: "PROPOSTA", dealId: deal.id, link: `/parcerias/${deal.id}`, group: true,
    title: `${actor.actorAgencyName} ${what}`, body: `"${deal.title}"` });
}
