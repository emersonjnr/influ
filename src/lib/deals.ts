// ============================================================
// Regras do ciclo da parceria + carteira com pagamento retido (escrow)
//
//  NEGOCIACAO → CONTRATO_PENDENTE → AGUARDANDO_PAGAMENTO → EM_EXECUCAO
//      → ENTREGUE → CONCLUIDA        (ou DISPUTA → admin decide)
//
// Todo movimento de dinheiro acontece dentro de uma "transação" do banco:
// ou tudo dá certo, ou nada muda. Nunca fica dinheiro "pela metade".
// No MVP o dinheiro é simulado. Em produção, estas mesmas funções
// chamariam um provedor com split/custódia (Asaas, Mercado Pago, Stripe Connect).
// ============================================================
import "server-only";
import { createHash } from "crypto";
import { and, eq, gte, lte, asc, sql, inArray } from "drizzle-orm";
import { db, deals, messages, users, transactions, reviews, influencerProfiles, brandProfiles, offers } from "@/db";
import type { Deal, Addon } from "@/db/schema";
import { AUTO_RELEASE_DAYS, FEE_PERCENT, brl, canInteract, dateBR, PLATFORM_LABEL, MAX_STRIKES, CHAT_BLOCK_HOURS, REVIEW_CRITERIA, formatDuration, formatHours } from "./constants";
import { summarizeScope, checkDelivery, moderateMessage } from "./ai";
import { scrubContact, cleanText } from "./moderation";
import type { CurrentUser } from "./auth";

export class DealError extends Error {}

export async function systemMessage(dealId: string, content: string) {
  await db.insert(messages).values({ dealId, content, isSystem: true });
}

/** Carrega a parceria garantindo que o usuário participa dela */
export async function loadDeal(dealId: string, user: CurrentUser) {
  await processAutoReleases();
  const deal = await db.query.deals.findFirst({
    where: eq(deals.id, dealId),
    with: {
      influencer: { with: { influencer: true } },
      brand: { with: { brand: true } },
      campaign: true,
      reviews: true,
    },
  });
  if (!deal) return null;
  if (user.role !== "ADMIN" && deal.influencerId !== user.id && deal.brandId !== user.id) return null;
  return deal;
}
export type FullDeal = NonNullable<Awaited<ReturnType<typeof loadDeal>>>;

function assertStatus(d: Deal, ...allowed: Deal["status"][]) {
  if (!allowed.includes(d.status)) throw new DealError("Ação não permitida nesta etapa da parceria.");
}
const isBrand = (d: Deal, u: CurrentUser) => d.brandId === u.id;
const isInfluencer = (d: Deal, u: CurrentUser) => d.influencerId === u.id;

// ---------------- criar parceria ----------------
export async function createDeal(input: {
  me: CurrentUser; otherUserId: string; campaignId?: string | null;
  title: string; deliverables: string; platform: string; amount: number; deadline?: Date | null; message: string;
  repeatOfId?: string | null; offerId?: string | null; addons?: Addon[];
}) {
  const other = await db.query.users.findFirst({
    where: eq(users.id, input.otherUserId), with: { influencer: true, brand: true },
  });
  if (!other) throw new DealError("Usuário não encontrado.");
  const influencer = input.me.role === "INFLUENCER" ? input.me : other;
  const brand = input.me.role === "BRAND" ? input.me : other;
  if (!influencer.influencer || !brand.brand) throw new DealError("Uma parceria precisa de uma marca e um influenciador.");
  if (!canInteract(influencer.influencer.tier, brand.brand.tier))
    throw new DealError("Os níveis são incompatíveis. A Influ conecta apenas níveis iguais ou vizinhos.");
  if (input.amount < 1000) throw new DealError("Valor mínimo de R$ 10,00.");

  const [deal] = await db.insert(deals).values({
    influencerId: influencer.id, brandId: brand.id, campaignId: input.campaignId ?? null,
    createdById: input.me.id, title: cleanText(input.title), deliverables: cleanText(input.deliverables),
    platform: input.platform, amount: input.amount, deadline: input.deadline ?? null,
    repeatOfId: input.repeatOfId ?? null, offerId: input.offerId ?? null, addons: input.addons ?? [],
  }).returning();
  await systemMessage(deal.id,
    `${input.me.name} ${input.repeatOfId ? "propôs repetir uma parceria que deu certo" : input.offerId ? "contratou um serviço" : "iniciou a parceria"}: "${deal.title}" — ${brl(deal.amount)} em ${PLATFORM_LABEL[deal.platform] ?? deal.platform}.`);
  if (input.message.trim()) await sendMessage(deal.id, input.me, input.message);
  await proposalCard(deal.id, input.me, deal.amount, deal.title);
  return deal;
}

/** Contratar um serviço da vitrine (com adicionais escolhidos) */
export async function hireOffer(me: CurrentUser, offerId: string, addonIdx: number[], platform: string | null, message: string) {
  if (me.role !== "BRAND") throw new DealError("Apenas marcas contratam serviços.");
  const o = await db.query.offers.findFirst({ where: eq(offers.id, offerId), with: { influencer: true } });
  if (!o || !o.active) throw new DealError("Serviço indisponível.");
  const chosen = addonIdx.map((i) => o.addons[i]).filter(Boolean);
  const amount = o.price + chosen.reduce((a, b) => a + b.price, 0);
  const hours = o.deliveryHours ?? o.deliveryDays * 24;
  const deliverables = [
    `- ${o.format}${o.durationSec ? ` (${formatDuration(o.durationSec)})` : ""} no ${PLATFORM_LABEL[platform ?? o.platform] ?? o.platform}: ${o.title}`,
    o.description && `- ${o.description}`,
    ...chosen.map((a) => `- Adicional: ${a.name}`),
    `- Prazo para publicar: ${formatHours(hours)} após o depósito`,
  ].filter(Boolean).join("\n");
  return createDeal({
    me, otherUserId: o.influencer.userId, title: o.title, deliverables, platform: platform ?? o.platform, amount,
    deadline: new Date(Date.now() + hours * 3600_000 + 2 * 86400_000), message, offerId: o.id, addons: chosen,
  });
}

// ---------------- cartão de proposta (Aceitar / Recusar) ----------------
/** Publica no chat um cartão "Fulano quer fechar por R$ X". A proposta anterior em aberto é substituída. */
export async function proposalCard(dealId: string, by: CurrentUser, amount: number, title: string) {
  await db.update(messages).set({ meta: sql`jsonb_set(${messages.meta}, '{state}', '"substituida"')` })
    .where(and(eq(messages.dealId, dealId), eq(messages.kind, "PROPOSAL"), sql`${messages.meta}->>'state' = 'aberta'`));
  await db.insert(messages).values({
    dealId, senderId: by.id, isSystem: true, kind: "PROPOSAL",
    content: `${by.name} gostaria de fechar "${title}" por ${brl(amount)}.`,
    meta: { amount, title, state: "aberta", by: by.id },
  });
}

export async function answerProposal(d: FullDeal, me: CurrentUser, messageId: string, accept: boolean) {
  const m = await db.query.messages.findFirst({ where: and(eq(messages.id, messageId), eq(messages.dealId, d.id)) });
  if (!m || m.kind !== "PROPOSAL" || m.meta?.state !== "aberta") throw new DealError("Essa proposta não está mais aberta.");
  if (m.meta.by === me.id) throw new DealError("Aguarde a resposta da outra parte.");
  await db.update(messages).set({ meta: { ...m.meta, state: accept ? "aceita" : "recusada" } }).where(eq(messages.id, m.id));
  if (accept) {
    await systemMessage(d.id, `🤝 ${me.name} aceitou a proposta de ${brl(m.meta.amount ?? d.amount)}. Gerando o contrato…`);
    await generateContract(d, me);
  } else {
    await systemMessage(d.id, `${me.name} recusou a proposta. Continuem conversando ou envie uma nova proposta em "Alterar proposta".`);
  }
}

// ---------------- chat ----------------
export async function sendMessage(dealId: string, me: CurrentUser, content: string) {
  const raw = content.trim().slice(0, 2000);
  if (!raw) throw new DealError("Mensagem vazia.");

  // chat bloqueado por advertências?
  const [fresh] = await db.select({ strikes: users.strikes, until: users.chatBlockedUntil }).from(users).where(eq(users.id, me.id));
  if (fresh.until && fresh.until > new Date())
    throw new DealError(`Seu chat está bloqueado até ${dateBR(fresh.until, true)} por tentativas de levar a negociação para fora da Influ.`);

  // 1) regras fixas: ocultam contatos antes de a mensagem ser gravada
  const scrub = scrubContact(raw);
  // 2) IA: só sinaliza o que escapou das regras
  const ai = scrub.masked ? { flagged: false } : await moderateMessage(raw);
  const flagged = scrub.masked || ai.flagged || scrub.warnings.length > 0;
  const reason = scrub.reasons[0] ?? ai.reason ?? scrub.warnings[0] ?? null;

  const [msg] = await db.insert(messages).values({
    dealId, senderId: me.id, content: scrub.text, flagged, flagReason: reason,
    hiddenContent: scrub.masked ? raw : null,
  }).returning();

  if (scrub.masked) {
    const strikes = fresh.strikes + 1;
    const block = strikes % MAX_STRIKES === 0;
    const until = block ? new Date(Date.now() + CHAT_BLOCK_HOURS * 3600_000) : null;
    await db.update(users).set({ strikes, ...(block ? { chatBlockedUntil: until } : {}) }).where(eq(users.id, me.id));
    await systemMessage(dealId, block
      ? `🚫 ${me.name} tentou passar contato externo pela ${MAX_STRIKES}ª vez e teve o chat bloqueado por ${CHAT_BLOCK_HOURS} horas. A equipe Influ foi avisada.`
      : `🛡️ Ocultamos um contato externo (${scrub.reasons.join(", ")}). Advertência ${strikes % MAX_STRIKES} de ${MAX_STRIKES} para ${me.name}. Fora da Influ não há contrato nem pagamento protegido.`);
  } else if (flagged) {
    await systemMessage(dealId,
      `🛡️ Lembrete: pagamentos e combinados só têm proteção dentro da Influ (detectamos ${reason}). O depósito é feito aqui e fica retido até a entrega.`);
  }
  return msg;
}

// ---------------- termos ----------------
export async function updateTerms(d: Deal, me: CurrentUser, t: { amount: number; deliverables: string; platform: string; deadline: Date | null }) {
  assertStatus(d, "NEGOCIACAO", "CONTRATO_PENDENTE");
  if (t.amount < 1000) throw new DealError("Valor mínimo de R$ 10,00.");
  await db.update(deals).set({
    ...t, deliverables: cleanText(t.deliverables), status: "NEGOCIACAO", contractText: null, contractHash: null,
    influencerSignedAt: null, brandSignedAt: null, influencerSignMeta: null, brandSignMeta: null,
  }).where(eq(deals.id, d.id));
  await systemMessage(d.id,
    `✏️ ${me.name} atualizou a proposta: ${brl(t.amount)} · ${PLATFORM_LABEL[t.platform] ?? t.platform}` +
    (t.deadline ? ` · prazo ${dateBR(t.deadline)}` : "") +
    (d.contractText ? ". O contrato anterior foi descartado e precisa ser gerado de novo." : "."));
  await proposalCard(d.id, me, t.amount, d.title);
}

// ---------------- contrato ----------------
export async function generateContract(d: FullDeal, me: CurrentUser) {
  assertStatus(d, "NEGOCIACAO");
  const chat = await db.select().from(messages).where(eq(messages.dealId, d.id)).orderBy(asc(messages.createdAt));
  const names = { [d.influencerId]: d.influencer.name, [d.brandId]: d.brand.name };
  const history = chat.filter((m) => !m.isSystem).map((m) => `${names[m.senderId!] ?? "?"}: ${m.content}`).join("\n");
  const scope = (await summarizeScope(history, d.deliverables)) ?? d.deliverables;
  const fee = Math.round((d.amount * FEE_PERCENT) / 100);

  const text = `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DIVULGAÇÃO DIGITAL
Nº ${d.id.slice(0, 8).toUpperCase()} — intermediado pela plataforma Influ

CONTRATANTE (MARCA): ${d.brand.brand?.companyName ?? d.brand.name}, representada por ${d.brand.name}, e-mail ${d.brand.email}.
CONTRATADO (INFLUENCIADOR): ${d.influencer.name} (${d.influencer.influencer?.handle ?? ""}), e-mail ${d.influencer.email}.

CLÁUSULA 1 — OBJETO
O CONTRATADO produzirá e publicará conteúdo de divulgação da CONTRATANTE na plataforma ${PLATFORM_LABEL[d.platform] ?? d.platform}, referente a "${d.title}".

CLÁUSULA 2 — ESCOPO E ENTREGAS
${scope}

CLÁUSULA 3 — PRAZO
A publicação deverá ocorrer até ${d.deadline ? dateBR(d.deadline) : "15 (quinze) dias após a confirmação do depósito"}.

CLÁUSULA 4 — VALOR E PAGAMENTO PROTEGIDO
4.1. Valor total: ${brl(d.amount)}.
4.2. A CONTRATANTE depositará o valor integral na Influ, que o manterá RETIDO até a conclusão da entrega.
4.3. Após a entrega, a CONTRATANTE terá ${AUTO_RELEASE_DAYS} dias para aprovar ou contestar. Sem manifestação, o valor é liberado automaticamente.
4.4. Do valor liberado, a Influ retém ${FEE_PERCENT}% (${brl(fee)}) a título de intermediação; o CONTRATADO recebe ${brl(d.amount - fee)}.

CLÁUSULA 5 — OBRIGAÇÕES DO CONTRATADO
Publicar conforme o escopo, identificar o conteúdo como publicidade (#publi), conforme o Guia de Publicidade por Influenciadores Digitais do CONAR, e manter a publicação no ar por no mínimo 30 dias.

CLÁUSULA 6 — OBRIGAÇÕES DA CONTRATANTE
Fornecer as informações e materiais necessários, efetuar o depósito e avaliar a entrega no prazo.

CLÁUSULA 7 — DIREITO DE USO DE IMAGEM
A CONTRATANTE poderá repostar o conteúdo em seus canais oficiais por 90 dias, com crédito ao CONTRATADO. Uso em mídia paga depende de acordo adicional.

CLÁUSULA 8 — DISPUTAS E CANCELAMENTO
8.1. Em caso de contestação, a Influ analisará o histórico desta negociação e decidirá pela liberação ou pelo estorno.
8.2. Antes do depósito, qualquer parte pode cancelar sem ônus. Após o depósito, o cancelamento segue a cláusula 8.1.
8.3. Negociações ou pagamentos realizados fora da plataforma não são cobertos por este contrato.

CLÁUSULA 9 — ACEITE ELETRÔNICO
As partes reconhecem a validade do aceite eletrônico (MP 2.200-2/2001, art. 10, §2º), registrado com data, hora, IP e o código de integridade abaixo.

Gerado em ${dateBR(new Date(), true)}.`;

  const hash = createHash("sha256").update(text).digest("hex");
  await db.update(deals).set({ contractText: text, contractHash: hash, status: "CONTRATO_PENDENTE" }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📄 ${me.name} gerou o contrato. Código de integridade: ${hash.slice(0, 16)}… Agora as duas partes precisam assinar.`);
}

export async function signContract(d: Deal, me: CurrentUser, meta: string) {
  assertStatus(d, "CONTRATO_PENDENTE");
  const now = new Date();
  const patch = isBrand(d, me)
    ? { brandSignedAt: now, brandSignMeta: meta }
    : isInfluencer(d, me) ? { influencerSignedAt: now, influencerSignMeta: meta } : null;
  if (!patch) throw new DealError("Apenas as partes podem assinar.");
  const bothSigned = isBrand(d, me) ? !!d.influencerSignedAt : !!d.brandSignedAt;
  await db.update(deals).set({ ...patch, ...(bothSigned ? { status: "AGUARDANDO_PAGAMENTO" as const } : {}) }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `✍️ ${me.name} assinou o contrato.` + (bothSigned ? " Contrato assinado pelas duas partes! A marca já pode fazer o depósito protegido." : ""));
}

// ---------------- escrow ----------------
export async function payEscrow(d: Deal, me: CurrentUser) {
  assertStatus(d, "AGUARDANDO_PAGAMENTO");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca faz o depósito.");
  await db.transaction(async (tx) => {
    const updated = await tx.update(users).set({ balance: sql`${users.balance} - ${d.amount}` })
      .where(and(eq(users.id, me.id), gte(users.balance, d.amount))).returning({ id: users.id });
    if (!updated.length) throw new DealError(`Saldo insuficiente. Adicione ${brl(d.amount)} na sua carteira.`);
    await tx.insert(transactions).values({ userId: me.id, dealId: d.id, type: "RETENCAO", amount: -d.amount, description: `Pagamento retido: ${d.title}` });
    await tx.update(deals).set({ escrowAmount: d.amount, paidAt: new Date(), status: "EM_EXECUCAO" }).where(eq(deals.id, d.id));
  });
  await systemMessage(d.id, `🔒 Depósito de ${brl(d.amount)} confirmado e RETIDO pela Influ. O influenciador já pode produzir; o valor é liberado após a aprovação da entrega.`);
}

export async function submitDelivery(d: Deal, me: CurrentUser, url: string, notes: string) {
  assertStatus(d, "EM_EXECUCAO");
  if (!isInfluencer(d, me)) throw new DealError("Apenas o influenciador envia a entrega.");
  notes = cleanText(notes);
  try { new URL(url); } catch { throw new DealError("Informe um link válido da publicação."); }
  const check = await checkDelivery(d.deliverables, d.platform, url, notes);
  const autoReleaseAt = new Date(Date.now() + AUTO_RELEASE_DAYS * 86400_000);
  await db.update(deals).set({
    deliveryUrl: url, deliveryNotes: notes, deliveredAt: new Date(), deliveryAiCheck: check, autoReleaseAt, status: "ENTREGUE",
  }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📦 ${me.name} enviou a entrega. A marca tem até ${dateBR(autoReleaseAt, true)} para aprovar ou contestar; depois disso o pagamento é liberado automaticamente.`);
}

/** Libera o dinheiro retido para o influencer (descontando a taxa) */
async function release(d: Deal, reason: string) {
  const fee = Math.round((d.escrowAmount * FEE_PERCENT) / 100);
  const net = d.escrowAmount - fee;
  await db.transaction(async (tx) => {
    const done = await tx.update(deals).set({ status: "CONCLUIDA", completedAt: new Date(), escrowAmount: 0 })
      .where(and(eq(deals.id, d.id), inArray(deals.status, ["ENTREGUE", "DISPUTA"]))).returning({ id: deals.id });
    if (!done.length) return; // já liberado por outra requisição
    await tx.update(users).set({ balance: sql`${users.balance} + ${net}` }).where(eq(users.id, d.influencerId));
    await tx.insert(transactions).values([
      { userId: d.influencerId, dealId: d.id, type: "LIBERACAO", amount: net, description: `Recebido: ${d.title}` },
      { userId: null, dealId: d.id, type: "TAXA", amount: fee, description: `Comissão Influ (${FEE_PERCENT}%)` },
    ]);
  });
  await systemMessage(d.id, `✅ ${reason} ${brl(net)} liberados para o influenciador (taxa Influ: ${brl(fee)}). Parceria concluída — avaliem um ao outro!`);
}

export async function approveDelivery(d: Deal, me: CurrentUser) {
  assertStatus(d, "ENTREGUE");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca aprova a entrega.");
  await release(d, `${me.name} aprovou a entrega.`);
}

export async function openDispute(d: Deal, me: CurrentUser, reason: string) {
  assertStatus(d, "ENTREGUE");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca pode contestar.");
  if (reason.trim().length < 10) throw new DealError("Explique o motivo da contestação.");
  await db.update(deals).set({ status: "DISPUTA", disputeReason: reason.trim(), autoReleaseAt: null }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `⚖️ ${me.name} contestou a entrega: "${reason.trim()}". O valor continua retido e a equipe Influ vai analisar.`);
}

export async function resolveDispute(d: Deal, me: CurrentUser, winner: "influencer" | "brand") {
  if (me.role !== "ADMIN") throw new DealError("Apenas administradores.");
  assertStatus(d, "DISPUTA");
  if (winner === "influencer") return release(d, "Disputa resolvida a favor do influenciador.");
  await db.transaction(async (tx) => {
    await tx.update(users).set({ balance: sql`${users.balance} + ${d.escrowAmount}` }).where(eq(users.id, d.brandId));
    await tx.insert(transactions).values({ userId: d.brandId, dealId: d.id, type: "ESTORNO", amount: d.escrowAmount, description: `Estorno: ${d.title}` });
    await tx.update(deals).set({ status: "CANCELADA", escrowAmount: 0, completedAt: new Date() }).where(eq(deals.id, d.id));
  });
  await systemMessage(d.id, `↩️ Disputa resolvida a favor da marca. ${brl(d.escrowAmount)} estornados para a carteira da marca.`);
}

export async function cancelDeal(d: Deal, me: CurrentUser) {
  assertStatus(d, "NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO");
  await db.update(deals).set({ status: "CANCELADA" }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `🚫 ${me.name} cancelou a parceria antes do depósito.`);
}

/** Liberação automática: se a marca não respondeu no prazo, o influencer recebe. */
export async function processAutoReleases() {
  const due = await db.select().from(deals)
    .where(and(eq(deals.status, "ENTREGUE"), lte(deals.autoReleaseAt, new Date())));
  for (const d of due) await release(d, "Prazo de revisão encerrado sem contestação: liberação automática.");
}

// ---------------- avaliações ----------------
export async function reviewDeal(d: Deal, me: CurrentUser, criteria: Record<string, number>, comment: string, showcase: boolean) {
  assertStatus(d, "CONCLUIDA");
  if (!isBrand(d, me) && !isInfluencer(d, me)) throw new DealError("Apenas as partes avaliam.");
  // quem avalia a marca é o influenciador, e vice-versa
  const keys = REVIEW_CRITERIA[isBrand(d, me) ? "INFLUENCER" : "BRAND"].map((c) => c.key);
  const scores: Record<string, number> = {};
  for (const k of keys) {
    const v = Math.round(Number(criteria[k]));
    if (!(v >= 1 && v <= 5)) throw new DealError("Dê uma nota de 1 a 5 em cada critério.");
    scores[k] = v;
  }
  const avg = Object.values(scores).reduce((a, b) => a + b, 0) / keys.length;
  const r = Math.round(avg);
  const targetId = isBrand(d, me) ? d.influencerId : d.brandId;
  await db.insert(reviews).values({ dealId: d.id, authorId: me.id, targetId, rating: r, criteria: scores, comment: cleanText(comment.trim()) })
    .onConflictDoNothing();
  // autorização para virar case de sucesso no feed
  await db.update(deals).set(isBrand(d, me) ? { showcaseBrand: showcase } : { showcaseInfluencer: showcase }).where(eq(deals.id, d.id));
  // recalcula a média do avaliado
  const [agg] = await db.select({ avg: sql<number>`avg(${reviews.rating})::float`, n: sql<number>`count(*)::int` })
    .from(reviews).where(eq(reviews.targetId, targetId));
  const patch = { rating: Math.round(agg.avg * 10) / 10, reviewsCount: agg.n };
  if (isBrand(d, me)) await db.update(influencerProfiles).set(patch).where(eq(influencerProfiles.userId, targetId));
  else await db.update(brandProfiles).set(patch).where(eq(brandProfiles.userId, targetId));
  await systemMessage(d.id, `⭐ ${me.name} deixou uma avaliação de ${r} estrela${r > 1 ? "s" : ""}.`);
}

// ---------------- carteira ----------------
export async function topUp(me: CurrentUser, amount: number) {
  if (amount < 1000 || amount > 100_000_000) throw new DealError("Valor entre R$ 10 e R$ 1.000.000.");
  await db.transaction(async (tx) => {
    await tx.update(users).set({ balance: sql`${users.balance} + ${amount}` }).where(eq(users.id, me.id));
    await tx.insert(transactions).values({ userId: me.id, type: "RECARGA", amount, description: "Recarga via Pix (simulado)" });
  });
}
export async function withdraw(me: CurrentUser, amount: number) {
  if (amount < 1000) throw new DealError("Saque mínimo de R$ 10,00.");
  await db.transaction(async (tx) => {
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${amount}` })
      .where(and(eq(users.id, me.id), gte(users.balance, amount))).returning({ id: users.id });
    if (!ok.length) throw new DealError("Saldo insuficiente.");
    await tx.insert(transactions).values({ userId: me.id, type: "SAQUE", amount: -amount, description: "Saque para conta bancária (simulado)" });
  });
}
