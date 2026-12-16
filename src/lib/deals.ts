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
import { and, eq, gte, lte, asc, sql, inArray, ne } from "drizzle-orm";
import { db, deals, messages, users, transactions, reviews, influencerProfiles, brandProfiles, offers, campaigns } from "@/db";
import type { Deal, Addon } from "@/db/schema";
import { asaasEnabled, paymentsClosed, PAYMENTS_SOON } from "./asaas";
import { RESULTS_AFTER_DAYS, BARTER_AUTO_CONFIRM_DAYS, barterFee, dealPrice, AUTO_RELEASE_DAYS, FEE_PERCENT, platformFee, dealFee, promoActive, PROMO_FREE_DEALS, MIN_DEAL_FEE, brl, canInteract, dateBR, PLATFORM_LABEL, MAX_STRIKES, CHAT_BLOCK_HOURS, REVIEW_CRITERIA, formatDuration, formatHours } from "./constants";
import { summarizeScope, checkDelivery, moderateMessage } from "./ai";
import { scrubContact, cleanText } from "./moderation";
import type { CurrentUser } from "./auth";
import { notify, notifyAdmins } from "./notify";
import { esc } from "./email";

export class DealError extends Error {}

export type PaymentInput = { paymentType?: "DINHEIRO" | "PERMUTA" | "MISTO"; barterDescription?: string | null; barterValue?: number };
/** Regras de pagamento: dinheiro (mín. R$ 10), permuta (descrição + valor declarado) ou os dois */
function checkPayment(amount: number, p: PaymentInput) {
  const type = p.paymentType ?? "DINHEIRO";
  const desc = cleanText((p.barterDescription ?? "").trim());
  if (type !== "PERMUTA" && amount < 1000) throw new DealError("Valor mínimo de R$ 10,00.");
  if (type !== "DINHEIRO") {
    if (desc.length < 5) throw new DealError("Descreva o que a marca vai entregar na permuta (ex.: jantar para 2 pessoas).");
    if (!p.barterValue || p.barterValue < 1000) throw new DealError("Informe o valor de mercado da permuta (mínimo R$ 10). Ele vai para o contrato.");
  }
  return { paymentType: type, amount: type === "PERMUTA" ? 0 : amount, barterDescription: type === "DINHEIRO" ? null : desc, barterValue: type === "DINHEIRO" ? 0 : p.barterValue! };
}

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
  if (user.role === "AGENCY") {
    // agência só vê (leitura) parcerias de quem está no time dela
    const { managesInfluencer } = await import("./agency");
    return (await managesInfluencer(user.id, deal.influencerId)) ? deal : null;
  }
  if (user.role !== "ADMIN" && deal.influencerId !== user.id && deal.brandId !== user.id) return null;
  return deal;
}
export type FullDeal = NonNullable<Awaited<ReturnType<typeof loadDeal>>>;

function assertStatus(d: Deal, ...allowed: Deal["status"][]) {
  if (!allowed.includes(d.status)) throw new DealError("Ação não permitida nesta etapa da parceria.");
}
const isBrand = (d: Deal, u: CurrentUser) => d.brandId === u.id;
const isInfluencer = (d: Deal, u: CurrentUser) => d.influencerId === u.id;
/** a outra parte da parceria (quem deve ser avisado) */
const otherSide = (d: Deal, u: CurrentUser) => (d.brandId === u.id ? d.influencerId : d.brandId);
const link = (d: { id: string }) => `/parcerias/${d.id}`;

// ---------------- criar parceria ----------------
export async function createDeal(input: {
  me: CurrentUser; otherUserId: string; campaignId?: string | null;
  title: string; deliverables: string; platform: string; amount: number; deadline?: Date | null; message: string;
  repeatOfId?: string | null; offerId?: string | null; addons?: Addon[];
  scriptRequired?: boolean; recurring?: boolean; collabId?: string | null;
} & PaymentInput) {
  const other = await db.query.users.findFirst({
    where: eq(users.id, input.otherUserId), with: { influencer: true, brand: true },
  });
  if (!other) throw new DealError("Usuário não encontrado.");
  const influencer = input.me.role === "INFLUENCER" ? input.me : other;
  const brand = input.me.role === "BRAND" ? input.me : other;
  if (!influencer.influencer || !brand.brand) throw new DealError("Uma parceria precisa de uma marca e um influenciador.");
  if (!canInteract(influencer.influencer.tier, brand.brand.tier))
    throw new DealError("Os níveis são incompatíveis. A Influ conecta apenas níveis iguais ou vizinhos.");
  // 🌱 Semente ainda não fecha parceria paga
  const { assertNotSeed } = await import("./seed-level");
  assertNotSeed(influencer.influencer, influencer.id === input.me.id);
  // menor de idade sem autorização do responsável ainda não negocia
  const { awaitingGuardian } = await import("./minors");
  if (awaitingGuardian(influencer)) throw new DealError(influencer.id === input.me.id
    ? "Sua conta está esperando a autorização do seu responsável. Assim que ele confirmar pelo e-mail, você pode negociar."
    : "Este perfil ainda não está disponível para parcerias.");
  // candidatura a campanha: ela precisa estar no ar (aberta e não agendada para o futuro)
  if (input.campaignId && !input.repeatOfId) {
    const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, input.campaignId) });
    if (!c || c.brandId !== brand.brand.id) throw new DealError("Campanha não encontrada.");
    if (!c.open || (c.publishAt && c.publishAt > new Date())) throw new DealError("Esta campanha não está recebendo candidaturas agora.");
  }
  // forma de pagamento, roteiro e renovação são decisões de quem paga: a MARCA.
  // Quando o influenciador (ou a agência dele) propõe, a proposta é sempre em dinheiro e sem essas opções.
  const brandDecides = input.me.role === "BRAND";
  if (!brandDecides) { input.paymentType = "DINHEIRO"; input.scriptRequired = false; input.recurring = false; }
  const pay = checkPayment(input.amount, input);
  // limite diário (5 candidaturas para influencer, 15 propostas para marca) — veja lib/quota.ts
  const { consumeQuota } = await import("./quota");
  await consumeQuota(input.me, !!input.repeatOfId);

  const [deal] = await db.insert(deals).values({
    influencerId: influencer.id, brandId: brand.id, campaignId: input.campaignId ?? null,
    createdById: input.me.id, title: cleanText(input.title), deliverables: cleanText(input.deliverables),
    platform: input.platform, ...pay, deadline: input.deadline ?? null,
    scriptRequired: !!input.scriptRequired, recurring: !!input.recurring, collabId: input.collabId ?? null,
    repeatOfId: input.repeatOfId ?? null, offerId: input.offerId ?? null, addons: input.addons ?? [],
  }).returning();
  await systemMessage(deal.id,
    `${input.me.name} ${input.repeatOfId ? "propôs repetir uma parceria que deu certo" : input.offerId ? "contratou um serviço" : "iniciou a parceria"}: "${deal.title}" — ${dealPrice(deal)} em ${PLATFORM_LABEL[deal.platform] ?? deal.platform}.` +
    (deal.barterDescription ? ` Permuta: ${deal.barterDescription}.` : ""));
  if (input.message.trim()) await sendMessage(deal.id, input.me, input.message);
  await proposalCard(deal.id, input.me, deal.amount, deal.title, deal);
  await notify({
    userId: otherSide(deal, input.me), kind: "PROPOSTA", dealId: deal.id, link: link(deal),
    title: `${input.me.name} quer fechar uma parceria`, body: `"${deal.title}" por ${dealPrice(deal)}`,
    email: {
      subject: `Nova proposta: ${deal.title} (${dealPrice(deal)})`,
      paragraphs: [`<b>${esc(input.me.name)}</b> ${input.offerId ? "contratou um serviço seu" : "quer fechar uma parceria com você"}: <b>"${esc(deal.title)}"</b> por <b>${dealPrice(deal)}</b>${deal.barterDescription ? ` (permuta: ${esc(deal.barterDescription)})` : ""}.`,
        "Abra o chat para conversar, aceitar ou fazer uma contraproposta."],
      cta: "Ver a proposta",
    },
  });
  const { notifyAgencyOf } = await import("./agency");
  await notifyAgencyOf(deal.influencerId, {
    title: input.me.role === "BRAND" ? `${influencer.name} recebeu uma proposta de ${brand.brand.companyName}` : `${influencer.name} se candidatou: ${deal.title}`,
    body: brl(deal.amount), link: link(deal), dealId: deal.id,
  });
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
export async function proposalCard(dealId: string, by: CurrentUser, amount: number, title: string, pay?: { paymentType: string; barterValue: number; barterDescription: string | null }) {
  await db.update(messages).set({ meta: sql`jsonb_set(${messages.meta}, '{state}', '"substituida"')` })
    .where(and(eq(messages.dealId, dealId), eq(messages.kind, "PROPOSAL"), sql`${messages.meta}->>'state' = 'aberta'`));
  await db.insert(messages).values({
    dealId, senderId: by.id, isSystem: true, kind: "PROPOSAL",
    content: `${by.name} gostaria de fechar "${title}" por ${pay ? dealPrice({ amount, ...pay }) : brl(amount)}.${pay?.barterDescription ? ` Permuta: ${pay.barterDescription}.` : ""}`,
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
    await notify({
      userId: otherSide(d, me), kind: "CONTRATO", dealId: d.id, link: link(d),
      title: `${me.name} aceitou sua proposta`, body: "O contrato foi gerado. Falta assinar.",
      email: {
        subject: `Proposta aceita! Assine o contrato de "${d.title}"`,
        paragraphs: [`<b>${esc(me.name)}</b> aceitou a proposta de <b>${brl(m.meta.amount ?? d.amount)}</b> para <b>"${esc(d.title)}"</b>.`,
          "O contrato já foi gerado a partir da conversa. Leia e assine para seguir para o pagamento protegido."],
        cta: "Ler e assinar o contrato",
      },
    });
  } else {
    await systemMessage(d.id, `${me.name} recusou a proposta. Continuem conversando ou envie uma nova proposta em "Alterar proposta".`);
    await notify({ userId: otherSide(d, me), kind: "PROPOSTA", dealId: d.id, link: link(d),
      title: `${me.name} recusou a proposta`, body: "Continuem conversando ou envie uma nova proposta." });
  }
}

// ---------------- chat ----------------
export async function sendMessage(dealId: string, me: CurrentUser & { actorId?: string }, content: string) {
  const raw = content.trim().slice(0, 2000);
  if (!raw) throw new DealError("Mensagem vazia.");
  // quem escreveu de verdade (a agência, quando ela negocia pelo influenciador)
  const authorId = me.actorId ?? me.id;

  // chat bloqueado por advertências? (vale para quem escreveu)
  const [fresh] = await db.select({ strikes: users.strikes, until: users.chatBlockedUntil }).from(users).where(eq(users.id, authorId));
  if (fresh.until && fresh.until > new Date())
    throw new DealError(`Seu chat está bloqueado até ${dateBR(fresh.until, true)} por tentativas de levar a negociação para fora da Influ.`);

  // 1) regras fixas: ocultam contatos antes de a mensagem ser gravada
  const scrub = scrubContact(raw);
  // 2) IA: só sinaliza o que escapou das regras
  const ai = scrub.masked ? { flagged: false } : await moderateMessage(raw);
  const flagged = scrub.masked || ai.flagged || scrub.warnings.length > 0;
  const reason = scrub.reasons[0] ?? ai.reason ?? scrub.warnings[0] ?? null;

  const [msg] = await db.insert(messages).values({
    dealId, senderId: authorId, content: scrub.text, flagged, flagReason: reason,
    hiddenContent: scrub.masked ? raw : null,
  }).returning();

  if (scrub.masked) {
    const strikes = fresh.strikes + 1;
    const block = strikes % MAX_STRIKES === 0;
    const until = block ? new Date(Date.now() + CHAT_BLOCK_HOURS * 3600_000) : null;
    await db.update(users).set({ strikes, ...(block ? { chatBlockedUntil: until } : {}) }).where(eq(users.id, authorId));
    await systemMessage(dealId, block
      ? `🚫 ${me.name} tentou passar contato externo pela ${MAX_STRIKES}ª vez e teve o chat bloqueado por ${CHAT_BLOCK_HOURS} horas. A equipe Influ foi avisada.`
      : `🛡️ Ocultamos um contato externo (${scrub.reasons.join(", ")}). Advertência ${strikes % MAX_STRIKES} de ${MAX_STRIKES} para ${me.name}. Fora da Influ não há contrato nem pagamento protegido.`);
  } else if (flagged) {
    await systemMessage(dealId,
      `🛡️ Lembrete: pagamentos e combinados só têm proteção dentro da Influ (detectamos ${reason}). O depósito é feito aqui e fica retido até a entrega.`);
  }
  const [deal] = await db.select({ id: deals.id, brandId: deals.brandId, influencerId: deals.influencerId, title: deals.title })
    .from(deals).where(eq(deals.id, dealId));
  if (deal) {
    await notify({
      userId: deal.brandId === me.id ? deal.influencerId : deal.brandId, kind: "MENSAGEM", dealId, link: link(deal), group: true,
      title: `Nova mensagem de ${me.name}`, body: scrub.text.slice(0, 120),
    });
  }
  return msg;
}

// ---------------- termos ----------------
export async function updateTerms(d: Deal, me: CurrentUser, t: { amount: number; deliverables: string; platform: string; deadline: Date | null; scriptRequired?: boolean; recurring?: boolean } & PaymentInput) {
  assertStatus(d, "NEGOCIACAO", "CONTRATO_PENDENTE");
  if (!isBrand(d, me)) {
    // o influenciador ajusta valor, prazo e entregas, mas não muda a forma de pagamento nem as opções da marca
    t = { ...t, paymentType: d.paymentType as PaymentInput["paymentType"], barterDescription: d.barterDescription, barterValue: d.barterValue,
      scriptRequired: d.scriptRequired, recurring: d.recurring, amount: d.paymentType === "PERMUTA" ? 0 : t.amount };
  }
  const pay = checkPayment(t.amount, t);
  await db.update(deals).set({
    platform: t.platform, deadline: t.deadline, ...pay, deliverables: cleanText(t.deliverables), status: "NEGOCIACAO", contractText: null, contractHash: null,
    scriptRequired: !!t.scriptRequired, recurring: !!t.recurring,
    influencerSignedAt: null, brandSignedAt: null, influencerSignMeta: null, brandSignMeta: null,
  }).where(eq(deals.id, d.id));
  await systemMessage(d.id,
    `✏️ ${me.name} atualizou a proposta: ${dealPrice(pay)}${pay.barterDescription ? ` (permuta: ${pay.barterDescription})` : ""} · ${PLATFORM_LABEL[t.platform] ?? t.platform}` +
    (t.deadline ? ` · prazo ${dateBR(t.deadline)}` : "") +
    (d.contractText ? ". O contrato anterior foi descartado e precisa ser gerado de novo." : "."));
  await proposalCard(d.id, me, pay.amount, d.title, pay);
  await notify({ userId: otherSide(d, me), kind: "PROPOSTA", dealId: d.id, link: link(d),
    title: `${me.name} enviou uma nova proposta`, body: `"${d.title}" por ${dealPrice(pay)}` });
}

// ---------------- contrato ----------------
/** Contratado menor de idade: identifica o responsável que assiste/representa e também assina */
function guardianClause(u: { birthDate: string | null; guardianName: string | null; guardianRelation: string | null; guardianTaxId: string | null }) {
  if (!u.birthDate || !u.guardianName) return "";
  const t = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).split("-").map(Number);
  const b = u.birthDate.split("-").map(Number);
  const age = t[0] - b[0] - (t[1] < b[1] || (t[1] === b[1] && t[2] < b[2]) ? 1 : 0);
  if (age >= 18) return "";
  const cpf = u.guardianTaxId ? `***.${u.guardianTaxId.slice(3, 6)}.${u.guardianTaxId.slice(6, 9)}-**` : "";
  return `
O CONTRATADO é menor de idade (${age} anos) e é ${age < 16 ? "representado" : "assistido"} neste ato por ${u.guardianName} (${u.guardianRelation ?? "responsável legal"}), CPF ${cpf}, que também assina este contrato. A CONTRATANTE declara que o conteúdo pedido é adequado para um criador menor de idade (Estatuto da Criança e do Adolescente e Guia de Publicidade por Influenciadores do CONAR) e não envolve bebidas alcoólicas, apostas, tabaco, armas ou conteúdo adulto.`;
}

/**
 * Promoção de lançamento: a parceria sai sem comissão se a marca OU o criador ainda não usou
 * as PROMO_FREE_DEALS parcerias grátis (canceladas não contam). Decidido ao gerar o contrato.
 */
async function promoFor(d: Deal) {
  if (!promoActive() || d.amount <= 0) return false;
  const used = async (col: typeof deals.brandId | typeof deals.influencerId, uid: string) =>
    (await db.select({ n: sql<number>`count(*)::int` }).from(deals)
      .where(and(eq(col, uid), eq(deals.feeWaived, true), ne(deals.id, d.id), ne(deals.status, "CANCELADA"))))[0].n;
  return (await used(deals.brandId, d.brandId)) < PROMO_FREE_DEALS || (await used(deals.influencerId, d.influencerId)) < PROMO_FREE_DEALS;
}

export async function generateContract(d: FullDeal, me: CurrentUser) {
  assertStatus(d, "NEGOCIACAO");
  const chat = await db.select().from(messages).where(eq(messages.dealId, d.id)).orderBy(asc(messages.createdAt));
  const names = { [d.influencerId]: d.influencer.name, [d.brandId]: d.brand.name };
  const history = chat.filter((m) => !m.isSystem).map((m) => `${names[m.senderId!] ?? "?"}: ${m.content}`).join("\n");
  const scope = (await summarizeScope(history, d.deliverables)) ?? d.deliverables;
  const feeWaived = await promoFor(d);
  const fee = feeWaived ? 0 : platformFee(d.amount);

  const text = `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DIVULGAÇÃO DIGITAL
Nº ${d.id.slice(0, 8).toUpperCase()} — intermediado pela plataforma Influ

CONTRATANTE (MARCA): ${d.brand.brand?.companyName ?? d.brand.name}, representada por ${d.brand.name}, e-mail ${d.brand.email}.
CONTRATADO (INFLUENCIADOR): ${d.influencer.name} (${d.influencer.influencer?.handle ?? ""}), e-mail ${d.influencer.email}.${guardianClause(d.influencer)}

CLÁUSULA 1 — OBJETO
O CONTRATADO produzirá e publicará conteúdo de divulgação da CONTRATANTE na plataforma ${PLATFORM_LABEL[d.platform] ?? d.platform}, referente a "${d.title}".

CLÁUSULA 2 — ESCOPO E ENTREGAS
${scope}

${d.scriptRequired ? `2.1. APROVAÇÃO DE ROTEIRO: antes de publicar, o CONTRATADO enviará pelo aplicativo o roteiro (texto, ideia ou rascunho) para aprovação da CONTRATANTE, que poderá pedir ajustes razoáveis. A publicação só ocorre após a aprovação.

` : ""}CLÁUSULA 3 — PRAZO
A publicação deverá ocorrer até ${d.deadline ? dateBR(d.deadline) : "15 (quinze) dias após a confirmação do depósito"}.

CLÁUSULA 4 — VALOR E PAGAMENTO PROTEGIDO
${d.paymentType === "PERMUTA" ? "4.1. Remuneração exclusivamente em PERMUTA (ver 4.5)." : `4.1. Valor em dinheiro: ${brl(d.amount)}.
4.2. A CONTRATANTE depositará o valor integral na Influ, que o manterá RETIDO até a conclusão da entrega.
4.3. Após a entrega, a CONTRATANTE terá ${AUTO_RELEASE_DAYS} dias para aprovar ou contestar. Sem manifestação, o valor é liberado automaticamente.
${feeWaived
  ? `4.4. PROMOÇÃO DE LANÇAMENTO: nesta parceria a Influ não cobra comissão de intermediação; o CONTRATADO recebe o valor integral de ${brl(d.amount)}.`
  : `4.4. Do valor liberado, a Influ retém ${FEE_PERCENT}% (mínimo de ${brl(MIN_DEAL_FEE)}), ou seja ${brl(fee)}, a título de intermediação; o CONTRATADO recebe ${brl(d.amount - fee)}.`}`}${d.paymentType !== "DINHEIRO" ? `
4.5. PERMUTA: a CONTRATANTE entregará ao CONTRATADO: ${d.barterDescription}. Valor de mercado declarado pelas partes: ${brl(d.barterValue)}.
4.6. Pela intermediação da permuta, a CONTRATANTE paga à Influ, em dinheiro e no ato do aceite, ${brl(barterFee(d.barterValue))}.
4.7. A entrega da permuta é comprovada por (a) validação, pela CONTRATANTE, do código de permuta apresentado pelo CONTRATADO, ou (b) confirmação de recebimento pelo CONTRATADO no aplicativo. Se a CONTRATANTE registrar o envio e o CONTRATADO não se manifestar em ${BARTER_AUTO_CONFIRM_DAYS} dias, o recebimento é considerado confirmado.
4.8. O CONTRATADO só é obrigado a publicar depois de confirmado o recebimento da permuta. Permutas não entregues podem ser contestadas no aplicativo.
4.9. A permuta tem valor econômico e pode ter efeitos fiscais para as partes, que são responsáveis pelas respectivas obrigações.` : ""}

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

${d.recurring ? `CLÁUSULA 8-A — RENOVAÇÃO MENSAL (EMBAIXADOR)
Este contrato se renova automaticamente a cada 30 dias, com as mesmas condições, até que qualquer parte encerre a renovação pelo aplicativo. Cada novo ciclo exige novo depósito da CONTRATANTE antes da produção, e o encerramento não afeta o ciclo em andamento.

` : ""}CLÁUSULA 9 — ACEITE ELETRÔNICO
As partes reconhecem a validade do aceite eletrônico (MP 2.200-2/2001, art. 10, §2º), registrado com data, hora, IP e o código de integridade abaixo.

Gerado em ${dateBR(new Date(), true)}.`;

  const hash = createHash("sha256").update(text).digest("hex");
  // divisão com a agência (se combinada): fica congelada nesta parceria a partir do contrato
  const { activeLink } = await import("./agency");
  const link = await activeLink(d.influencerId);
  await db.update(deals).set({
    contractText: text, contractHash: hash, status: "CONTRATO_PENDENTE", feeWaived,
    agencyId: link?.splitPct ? link.agencyId : null, agencyPct: link?.splitPct ?? 0,
  }).where(eq(deals.id, d.id));
  if (feeWaived) await systemMessage(d.id, "🎁 Promoção de lançamento: esta parceria sai sem comissão da Influ. O criador recebe o valor integral.");
  await systemMessage(d.id, `📄 ${me.name} gerou o contrato. Código de integridade: ${hash.slice(0, 16)}… Agora as duas partes precisam assinar.`);
}

export async function signContract(d: Deal, me: CurrentUser, meta: string) {
  assertStatus(d, "CONTRATO_PENDENTE");
  const now = new Date();
  const patch = isBrand(d, me)
    ? { brandSignedAt: now, brandSignMeta: meta }
    : isInfluencer(d, me) ? { influencerSignedAt: now, influencerSignMeta: meta } : null;
  if (!patch) throw new DealError("Apenas as partes podem assinar.");
  const partiesSigned = isBrand(d, me) ? !!d.influencerSignedAt : !!d.brandSignedAt;
  // influenciador menor de idade: depois das duas partes, falta o responsável
  const inf = await db.query.users.findFirst({ where: eq(users.id, d.influencerId) });
  const { isMinor, requestGuardianSignature } = await import("./minors");
  const needGuardian = !!inf && isMinor(inf) && !d.guardianSignedAt;
  const bothSigned = partiesSigned && !needGuardian;
  await db.update(deals).set({ ...patch, ...(bothSigned ? { status: "AGUARDANDO_PAGAMENTO" as const } : {}) }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `✍️ ${me.name} assinou o contrato.` + (bothSigned ? " Contrato assinado pelas duas partes! A marca já pode fazer o depósito protegido."
    : partiesSigned && needGuardian ? ` Agora falta a assinatura do responsável legal de ${inf!.name.split(" ")[0]} (enviamos o link por e-mail).` : ""));
  if (partiesSigned && needGuardian) {
    await requestGuardianSignature(d.id);
    return;
  }
  if (!bothSigned) {
    await notify({
      userId: otherSide(d, me), kind: "CONTRATO", dealId: d.id, link: link(d),
      title: `${me.name} assinou o contrato`, body: "Só falta a sua assinatura.",
      email: {
        subject: `Falta só você assinar: "${d.title}"`,
        paragraphs: [`<b>${esc(me.name)}</b> já assinou o contrato de <b>"${esc(d.title)}"</b> (${brl(d.amount)}).`, "Assine para a parceria seguir."],
        cta: "Assinar agora",
      },
    });
  } else {
    await contractFullySigned(d);
  }
}

/** Todas as assinaturas feitas: avisa a marca para depositar e o criador para aguardar */
async function contractFullySigned(d: Deal) {
  {
    await notify({
      userId: d.brandId, kind: "PAGAMENTO", dealId: d.id, link: link(d),
      title: "Contrato assinado! Faça o depósito", body: `${brl(d.amount)} ficam retidos até a entrega.`,
      email: {
        subject: `Contrato assinado: faça o depósito de "${d.title}"`,
        paragraphs: [`O contrato de <b>"${esc(d.title)}"</b> foi assinado pelas duas partes.`,
          `Agora é só depositar <b>${brl(d.amount)}</b>. O valor fica <b>retido pela Influ</b> e só é liberado para o influenciador depois que você aprovar a entrega.`],
        cta: "Fazer o depósito protegido",
      },
    });
    await notify({ userId: d.influencerId, kind: "CONTRATO", dealId: d.id, link: link(d),
      title: "Contrato assinado pelas duas partes", body: "Assim que a marca depositar, você será avisado para produzir." });
  }
}

/** O responsável legal assina pelo link do e-mail (sem precisar de conta) */
export async function guardianSign(token: string, typedCpf: string, meta: string) {
  const { findGuardianDeal } = await import("./minors");
  const d = await findGuardianDeal(token);
  if (!d) throw new DealError("Link inválido ou contrato já assinado.");
  if (d.status !== "CONTRATO_PENDENTE") throw new DealError("Este contrato não está esperando assinatura.");
  if (onlyDigitsLocal(typedCpf) !== d.influencer.guardianTaxId) throw new DealError("O CPF não confere com o do responsável cadastrado.");
  const parties = !!d.brandSignedAt && !!d.influencerSignedAt;
  await db.update(deals).set({ guardianSignedAt: new Date(), guardianSignMeta: meta.slice(0, 300), guardianSignToken: null,
    ...(parties ? { status: "AGUARDANDO_PAGAMENTO" as const } : {}) }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `✍️ ${d.influencer.guardianName} (responsável legal) assinou o contrato.` + (parties ? " Todas as assinaturas feitas! A marca já pode fazer o depósito protegido." : ""));
  if (parties) await contractFullySigned(d);
  return d;
}
const onlyDigitsLocal = (s: string) => s.replace(/\D/g, "");

// ---------------- escrow ----------------
export async function payEscrow(d: Deal, me: CurrentUser) {
  assertStatus(d, "AGUARDANDO_PAGAMENTO");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca faz o depósito.");
  if (paymentsClosed()) throw new DealError(PAYMENTS_SOON);
  const hasBarter = d.paymentType !== "DINHEIRO";
  const fee = hasBarter ? barterFee(d.barterValue) : 0;   // taxa da Influ sobre a permuta (em dinheiro)
  const total = d.amount + fee;
  const voucher = hasBarter ? newVoucher() : null;
  await db.transaction(async (tx) => {
    const updated = await tx.update(users).set({ balance: sql`${users.balance} - ${total}` })
      .where(and(eq(users.id, me.id), gte(users.balance, total))).returning({ id: users.id });
    if (!updated.length) throw new DealError(`Saldo insuficiente. Adicione ${brl(total)} na sua carteira.`);
    if (d.amount > 0) await tx.insert(transactions).values({ userId: me.id, dealId: d.id, type: "RETENCAO", amount: -d.amount, description: `Pagamento retido: ${d.title}` });
    if (fee > 0) await tx.insert(transactions).values([
      { userId: me.id, dealId: d.id, type: "TAXA_PERMUTA", amount: -fee, description: `Taxa Influ sobre a permuta: ${d.title}` },
      { userId: null, dealId: d.id, type: "TAXA", amount: fee, description: "Comissão Influ sobre permuta" },
    ]);
    await tx.update(deals).set({
      escrowAmount: d.amount, paidAt: new Date(), status: "EM_EXECUCAO",
      ...(hasBarter ? { barterFee: fee, barterStatus: "PENDENTE", barterVoucher: voucher } : {}),
    }).where(eq(deals.id, d.id));
  });
  if (d.amount > 0) await systemMessage(d.id, `🔒 Depósito de ${brl(d.amount)} confirmado e RETIDO pela Influ. O influenciador já pode produzir; o valor é liberado após a aprovação da entrega.`);
  if (hasBarter) await systemMessage(d.id, `🎁 Permuta registrada: ${d.barterDescription} (valor declarado ${brl(d.barterValue)}). A marca entrega e o recebimento é confirmado pelo código ${voucher} ou pelo influenciador no app.`);
  await notify({
    userId: d.influencerId, kind: "PAGAMENTO", dealId: d.id, link: link(d),
    title: hasBarter ? "Permuta confirmada pela marca" : "Pagamento garantido! Pode produzir",
    body: hasBarter ? `Seu código de permuta: ${voucher}` : `${brl(d.amount)} retidos pela Influ para "${d.title}"`,
    email: {
      subject: hasBarter ? `🎁 Permuta confirmada: "${d.title}"` : `💰 ${brl(d.amount)} garantidos: pode produzir "${d.title}"`,
      paragraphs: hasBarter ? [
        `<b>${esc(me.name)}</b> confirmou a permuta: <b>${esc(d.barterDescription ?? "")}</b>${d.amount > 0 ? ` e depositou <b>${brl(d.amount)}</b>, retidos pela Influ` : ""}.`,
        `Seu código de permuta é <b style="font-size:18px;letter-spacing:2px">${voucher}</b>. Apresente na loja (a marca valida no app) ou confirme no app quando receber. Você só precisa publicar depois de receber.`,
      ] : [`<b>${esc(me.name)}</b> depositou <b>${brl(d.amount)}</b> e o valor está <b>retido pela Influ</b>.`,
        `Pode produzir com tranquilidade${d.deadline ? ` — o prazo de publicação é <b>${dateBR(d.deadline)}</b>` : ""}. Quando publicar, envie o link pelo app para liberar o pagamento.`],
      cta: "Ver a parceria",
    },
  });
}

export async function submitDelivery(d: Deal, me: CurrentUser, url: string, notes: string) {
  assertStatus(d, "EM_EXECUCAO");
  if (!isInfluencer(d, me)) throw new DealError("Apenas o influenciador envia a entrega.");
  if (d.scriptRequired && d.scriptStatus !== "APROVADO")
    throw new DealError("Esta parceria exige aprovação do roteiro antes de publicar. Envie o roteiro para a marca.");
  if (d.paymentType !== "DINHEIRO" && d.barterStatus !== "RECEBIDA")
    throw new DealError("Primeiro confirme o recebimento da permuta. Isso protege você: só publica depois de receber.");
  notes = cleanText(notes);
  try { const u = new URL(url); if (u.protocol !== "https:" && u.protocol !== "http:") throw 0; } catch { throw new DealError("Informe um link válido da publicação (começando com https://)."); }
  const check = await checkDelivery(d.deliverables, d.platform, url, notes);
  const autoReleaseAt = new Date(Date.now() + AUTO_RELEASE_DAYS * 86400_000);
  await db.update(deals).set({
    deliveryUrl: url, deliveryNotes: notes, deliveredAt: new Date(), deliveryAiCheck: check, autoReleaseAt, status: "ENTREGUE",
  }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📦 ${me.name} enviou a entrega. A marca tem até ${dateBR(autoReleaseAt, true)} para aprovar ou contestar; depois disso o pagamento é liberado automaticamente.`);
  await notify({
    userId: d.brandId, kind: "ENTREGA", dealId: d.id, link: link(d),
    title: `${me.name} publicou! Confira a entrega`, body: `Aprove ou conteste até ${dateBR(autoReleaseAt, true)}`,
    email: {
      subject: `📦 Entrega de "${d.title}": confira e aprove`,
      paragraphs: [`<b>${esc(me.name)}</b> publicou o conteúdo combinado em <b>"${esc(d.title)}"</b>.`,
        `Você tem até <b>${dateBR(autoReleaseAt, true)}</b> para aprovar ou contestar. Sem resposta, o pagamento é liberado automaticamente, como diz o contrato.`],
      cta: "Conferir a entrega",
    },
  });
}

/** Libera o dinheiro retido para o influencer (descontando a taxa) */
async function release(d: Deal, reason: string) {
  const fee = dealFee(d, d.escrowAmount);
  // parte da agência: % do valor total, combinada entre agência e influenciador e congelada no contrato
  const agencyCut = d.agencyId && d.agencyPct > 0 ? Math.round((d.escrowAmount * d.agencyPct) / 100) : 0;
  const net = d.escrowAmount - fee - agencyCut; // o que cai na carteira do influenciador
  await db.transaction(async (tx) => {
    const done = await tx.update(deals).set({ status: "CONCLUIDA", completedAt: new Date(), escrowAmount: 0 })
      .where(and(eq(deals.id, d.id), inArray(deals.status, ["ENTREGUE", "DISPUTA"]))).returning({ id: deals.id });
    if (!done.length) return; // já liberado por outra requisição
    if (d.escrowAmount > 0) {
      await tx.update(users).set({ balance: sql`${users.balance} + ${net}` }).where(eq(users.id, d.influencerId));
      await tx.insert(transactions).values([
        { userId: d.influencerId, dealId: d.id, type: "LIBERACAO", amount: net, description: agencyCut ? `Recebido: ${d.title} (já descontada a agência)` : `Recebido: ${d.title}` },
        ...(fee > 0 ? [{ userId: null, dealId: d.id, type: "TAXA" as const, amount: fee, description: `Comissão Influ (${FEE_PERCENT}%)` }] : []),
      ]);
      if (agencyCut) {
        await tx.update(users).set({ balance: sql`${users.balance} + ${agencyCut}` }).where(eq(users.id, d.agencyId!));
        await tx.insert(transactions).values({ userId: d.agencyId!, dealId: d.id, type: "LIBERACAO", amount: agencyCut, description: `Repasse da agência (${d.agencyPct}%): ${d.title}` });
      }
    }
  });
  await systemMessage(d.id, d.escrowAmount > 0
    ? `✅ ${reason} ${brl(net + agencyCut)} liberados para o influenciador (${fee ? `taxa Influ: ${brl(fee)}` : "sem comissão: promoção de lançamento"}). Parceria concluída — avaliem um ao outro!`
    : `✅ ${reason} Parceria em permuta concluída — avaliem um ao outro!`);
  await notify({
    userId: d.influencerId, kind: "RECEBIDO", dealId: d.id, link: link(d),
    title: d.escrowAmount > 0 ? `Você recebeu ${brl(net)}` : "Parceria concluída!", body: `"${d.title}" concluída.${d.escrowAmount > 0 ? " Já está no seu saldo." : ""}`,
    email: {
      subject: d.escrowAmount > 0 ? `💰 Você recebeu ${brl(net)} por "${d.title}"` : `🤝 Parceria concluída: "${d.title}"`,
      paragraphs: [`${esc(reason)}`, d.escrowAmount > 0
        ? `<b>${brl(net)}</b> já estão no seu saldo da Influ (valor ${brl(d.escrowAmount)}${fee ? ` − taxa Influ ${brl(fee)}` : ", sem comissão da Influ"}${agencyCut ? ` − agência ${d.agencyPct}% ${brl(agencyCut)}` : ""}).`
        : "Era uma parceria em permuta: o produto/serviço da marca já foi confirmado como recebido.",
        "Que tal avaliar a marca? Boas avaliações fazem seu perfil subir na vitrine."],
      cta: "Avaliar e ver meu saldo",
    },
  });
  await notify({ userId: d.brandId, kind: "AVALIACAO", dealId: d.id, link: link(d),
    title: "Parceria concluída! Avalie o influenciador", body: `"${d.title}"` });
  // indicação: na 1ª parceria concluída de quem foi indicado, quem indicou ganha o bônus
  const { rewardReferrer } = await import("./referral");
  await rewardReferrer(d.influencerId); await rewardReferrer(d.brandId);
  // embaixador: cria o próximo ciclo automaticamente
  if (d.recurring && !d.recurringEndedAt) await createNextCycle(d);
  const { notifyAgencyOf } = await import("./agency");
  await notifyAgencyOf(d.influencerId, { title: agencyCut ? `Repasse de ${brl(agencyCut)} na sua carteira` : "Parceria do time concluída", body: `"${d.title}"`, link: link(d), dealId: d.id });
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
  await notify({
    userId: d.influencerId, kind: "DISPUTA", dealId: d.id, link: link(d),
    title: `${me.name} contestou a entrega`, body: reason.trim().slice(0, 120),
    email: {
      subject: `⚖️ A entrega de "${d.title}" foi contestada`,
      paragraphs: [`<b>${esc(me.name)}</b> contestou a entrega com o motivo: <i>"${esc(reason.trim())}"</i>.`,
        "O valor continua retido. A equipe Influ vai analisar o histórico da conversa. Se quiser, explique seu lado no chat."],
      cta: "Responder no chat",
    },
  });
  await notifyAdmins({ kind: "DISPUTA", dealId: d.id, link: "/admin", title: "Nova disputa para analisar", body: `"${d.title}" — ${brl(d.escrowAmount)}` });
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
  for (const [userId, txt] of [[d.brandId, `${brl(d.escrowAmount)} voltaram para a sua carteira.`], [d.influencerId, "A disputa foi resolvida a favor da marca."]] as const) {
    await notify({ userId, kind: "DISPUTA", dealId: d.id, link: link(d), title: "Disputa resolvida", body: txt,
      email: { subject: `Disputa resolvida: "${d.title}"`, paragraphs: [`A equipe Influ analisou a parceria <b>"${esc(d.title)}"</b>.`, txt], cta: "Ver detalhes" } });
  }
}

export async function cancelDeal(d: Deal, me: CurrentUser) {
  assertStatus(d, "NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO");
  await db.update(deals).set({ status: "CANCELADA" }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `🚫 ${me.name} cancelou a parceria antes do depósito.`);
  await notify({ userId: otherSide(d, me), kind: "CANCELADA", dealId: d.id, link: link(d),
    title: `${me.name} cancelou a parceria`, body: `"${d.title}"` });
}

/** Liberação automática: se a marca não respondeu no prazo, o influencer recebe. */
export async function processAutoReleases() {
  // permuta marcada como entregue pela marca e sem resposta do influenciador: confirma sozinha (regra do contrato)
  const stale = await db.update(deals).set({ barterStatus: "RECEBIDA", barterReceivedAt: new Date(), barterConfirmedBy: "AUTOMATICO" })
    .where(and(eq(deals.barterStatus, "ENVIADA"), lte(deals.barterSentAt, new Date(Date.now() - BARTER_AUTO_CONFIRM_DAYS * 86400_000))))
    .returning({ id: deals.id });
  for (const s of stale) await systemMessage(s.id, `🎁 Recebimento da permuta confirmado automaticamente (${BARTER_AUTO_CONFIRM_DAYS} dias sem contestação).`);
  // prova de resultado: 7 dias depois da entrega, pede os números da publicação
  const due7 = await db.update(deals).set({ metricsRequestedAt: new Date() }).where(and(
    eq(deals.status, "CONCLUIDA"), sql`${deals.metricsRequestedAt} is null`, sql`${deals.metricsSubmittedAt} is null`,
    lte(deals.deliveredAt, new Date(Date.now() - RESULTS_AFTER_DAYS * 86400_000)),
  )).returning({ id: deals.id, title: deals.title, influencerId: deals.influencerId });
  for (const r of due7) await notify({ userId: r.influencerId, kind: "ENTREGA", dealId: r.id, link: `/parcerias/${r.id}#resultados`,
    title: "Como foi a publi? Envie os resultados", body: `"${r.title}": alcance, visualizações e cliques`,
    email: { subject: `📊 Envie os resultados de "${r.title}"`, paragraphs: ["Já faz uma semana da sua publicação. Mande os números (alcance, visualizações, curtidas, cliques) e um print das estatísticas.", "Perfis com resultados comprovados aparecem melhor na vitrine e fecham mais parcerias."], cta: "Enviar resultados" } });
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
  await notify({ userId: targetId, kind: "AVALIACAO", dealId: d.id, link: link(d),
    title: `${me.name} te avaliou com ${r} estrela${r > 1 ? "s" : ""}`, body: comment.trim().slice(0, 120) });
}

// ---------------- carteira ----------------
export async function topUp(me: CurrentUser, amount: number) {
  // com pagamentos reais ligados, saldo só entra por cobrança paga (nunca "de graça")
  if (paymentsClosed()) throw new DealError(PAYMENTS_SOON);
  if (asaasEnabled()) throw new DealError("Use \"Gerar pagamento\" para adicionar saldo.");
  if (amount < 1000 || amount > 100_000_000) throw new DealError("Valor entre R$ 10 e R$ 1.000.000.");
  await db.transaction(async (tx) => {
    await tx.update(users).set({ balance: sql`${users.balance} + ${amount}` }).where(eq(users.id, me.id));
    await tx.insert(transactions).values({ userId: me.id, type: "RECARGA", amount, description: "Recarga via Pix (simulado)" });
  });
}
export async function withdraw(me: CurrentUser, amount: number) {
  if (paymentsClosed()) throw new DealError(PAYMENTS_SOON);
  if (asaasEnabled()) throw new DealError("Cadastre sua chave Pix e use \"Sacar\".");
  if (amount < 1000) throw new DealError("Saque mínimo de R$ 10,00.");
  await db.transaction(async (tx) => {
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${amount}` })
      .where(and(eq(users.id, me.id), gte(users.balance, amount))).returning({ id: users.id });
    if (!ok.length) throw new DealError("Saldo insuficiente.");
    await tx.insert(transactions).values({ userId: me.id, type: "SAQUE", amount: -amount, description: "Saque para conta bancária (simulado)" });
  });
}


// ============================================================
// PERMUTA: como a Influ audita algo que não é dinheiro
//
// O produto/serviço não passa pela Influ, então registramos PROVAS:
//  1. Contrato com descrição e VALOR DECLARADO da permuta (cláusula 4.5).
//  2. Taxa da Influ paga em DINHEIRO pela marca no aceite (a receita não depende da permuta).
//  3. Código de permuta: o influenciador apresenta na loja e a MARCA valida no app
//     (prova de que os dois estiveram juntos; vale para jantar, serviço, experiência).
//  4. Ou a marca registra o envio com comprovante (rastreio, nota fiscal) e o
//     INFLUENCIADOR confirma o recebimento. Se ele sumir, confirma sozinho em 7 dias.
//  5. "Não recebi" abre disputa com tudo isso anexado para o admin decidir.
//  6. O influenciador só precisa publicar DEPOIS de confirmado o recebimento.
// ============================================================
function newVoucher() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "PX-" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => A[x % A.length]).join("");
}

function assertBarter(d: Deal, ...allowed: string[]) {
  if (d.paymentType === "DINHEIRO" || d.status !== "EM_EXECUCAO") throw new DealError("Esta parceria não tem permuta em andamento.");
  if (!allowed.includes(d.barterStatus ?? "")) throw new DealError("Ação não permitida nesta etapa da permuta.");
}

/** Marca: "já entreguei/enviei" + comprovante */
export async function markBarterSent(d: Deal, me: CurrentUser, proof: string) {
  assertBarter(d, "PENDENTE");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca registra o envio.");
  const p = cleanText(proof.trim()).slice(0, 300);
  if (p.length < 4) throw new DealError("Informe um comprovante: código de rastreio, número da nota, data da retirada…");
  await db.update(deals).set({ barterStatus: "ENVIADA", barterSentAt: new Date(), barterProof: p }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📦 ${me.name} registrou a entrega da permuta. Comprovante: ${p}. Influenciador, confirme quando receber (sem resposta em ${BARTER_AUTO_CONFIRM_DAYS} dias, conta como recebida).`);
  await notify({ userId: d.influencerId, kind: "ENTREGA", dealId: d.id, link: link(d), title: "A marca enviou sua permuta", body: "Confirme no app quando receber.",
    email: { subject: `🎁 Sua permuta de "${d.title}" foi enviada`, paragraphs: [`<b>${esc(me.name)}</b> registrou a entrega: ${esc(d.barterDescription ?? "")}.`, `Comprovante informado: <b>${esc(p)}</b>.`, `Quando receber, confirme no app. Se não chegar, use "Não recebi". Sem resposta em ${BARTER_AUTO_CONFIRM_DAYS} dias, o recebimento é confirmado automaticamente.`], cta: "Confirmar recebimento" } });
}

/** Marca valida o código que o influenciador mostrou na loja = prova mais forte */
export async function validateVoucher(d: Deal, me: CurrentUser, code: string) {
  assertBarter(d, "PENDENTE", "ENVIADA");
  if (!isBrand(d, me)) throw new DealError("Apenas a marca valida o código.");
  if (code.trim().toUpperCase() !== d.barterVoucher) throw new DealError("Código não confere. Peça para o influenciador mostrar o código da tela da parceria.");
  await db.update(deals).set({ barterStatus: "RECEBIDA", barterReceivedAt: new Date(), barterConfirmedBy: "VOUCHER" }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `✅ ${me.name} validou o código ${d.barterVoucher}: permuta entregue pessoalmente. Agora é com o influenciador publicar.`);
  await notify({ userId: d.influencerId, kind: "ENTREGA", dealId: d.id, link: link(d), title: "Permuta validada! Pode publicar", body: `"${d.title}"` });
}

/** Influenciador confirma que recebeu */
export async function confirmBarter(d: Deal, me: CurrentUser) {
  assertBarter(d, "PENDENTE", "ENVIADA");
  if (!isInfluencer(d, me) || (me as { actorId?: string }).actorId) throw new DealError("Só o próprio influenciador confirma o recebimento.");
  await db.update(deals).set({ barterStatus: "RECEBIDA", barterReceivedAt: new Date(), barterConfirmedBy: "INFLUENCER" }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `✅ ${me.name} confirmou o recebimento da permuta.`);
  await notify({ userId: d.brandId, kind: "ENTREGA", dealId: d.id, link: link(d), title: `${me.name} recebeu a permuta`, body: "Agora é aguardar a publicação." });
}

/** Influenciador: "não recebi" → disputa com as provas para o admin */
export async function contestBarter(d: Deal, me: CurrentUser, reason: string) {
  assertBarter(d, "PENDENTE", "ENVIADA");
  if (!isInfluencer(d, me) || (me as { actorId?: string }).actorId) throw new DealError("Só o próprio influenciador pode contestar.");
  const r = cleanText(reason.trim());
  if (r.length < 10) throw new DealError("Conte o que aconteceu (mínimo 10 letras).");
  await db.update(deals).set({ barterStatus: "CONTESTADA", status: "DISPUTA", disputeReason: `Permuta não recebida: ${r}`, autoReleaseAt: null }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `⚖️ ${me.name} informou que NÃO recebeu a permuta: "${r}". A equipe Influ vai analisar o comprovante e a conversa.`);
  await notify({ userId: d.brandId, kind: "DISPUTA", dealId: d.id, link: link(d), title: `${me.name} diz que não recebeu a permuta`, body: r.slice(0, 120),
    email: { subject: `⚖️ Permuta contestada: "${d.title}"`, paragraphs: [`<b>${esc(me.name)}</b> informou que não recebeu: <i>"${esc(r)}"</i>.`, "Responda no chat com o comprovante. A equipe Influ vai decidir."], cta: "Responder" } });
  await notifyAdmins({ kind: "DISPUTA", dealId: d.id, link: `/parcerias/${d.id}`, title: "Permuta contestada", body: `"${d.title}"` });
}


// ============================================================
// APROVAÇÃO DE ROTEIRO: o influenciador mostra a ideia ANTES de publicar
// (menos retrabalho, menos disputa: a marca não pode reclamar do que já aprovou)
// ============================================================
export async function submitScript(d: Deal, me: CurrentUser, text: string) {
  if (!["CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO"].includes(d.status)) throw new DealError("O roteiro é enviado depois do contrato e antes da publicação.");
  if (!isInfluencer(d, me)) throw new DealError("Apenas o influenciador (ou a agência dele) envia o roteiro.");
  if (d.scriptStatus === "APROVADO") throw new DealError("O roteiro já foi aprovado.");
  const t = cleanText(text.trim()).slice(0, 4000);
  if (t.length < 20) throw new DealError("Descreva o roteiro com um pouco mais de detalhe (cenas, falas, quando a marca aparece).");
  const round = d.scriptStatus === "AJUSTES" ? " (versão ajustada)" : "";
  await db.update(deals).set({ scriptText: t, scriptStatus: "ENVIADO", scriptFeedback: null, scriptUpdatedAt: new Date() }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📝 ${me.name} enviou o roteiro${round} para aprovação.`);
  await notify({ userId: d.brandId, kind: "ENTREGA", dealId: d.id, link: link(d), title: `Roteiro${round} para aprovar`, body: `"${d.title}"`,
    email: { subject: `📝 Roteiro de "${d.title}" aguardando sua aprovação`, paragraphs: [`<b>${esc(me.name)}</b> enviou o roteiro${round}:`, `<i style="white-space:pre-wrap">${esc(t.slice(0, 600))}${t.length > 600 ? "…" : ""}</i>`, "Aprove ou peça ajustes pelo app. Aprovar antes evita retrabalho depois."], cta: "Ver e aprovar" } });
}

export async function reviewScript(d: Deal, me: CurrentUser, approve: boolean, feedback: string) {
  if (!isBrand(d, me)) throw new DealError("Apenas a marca aprova o roteiro.");
  if (d.scriptStatus !== "ENVIADO") throw new DealError("Não há roteiro aguardando aprovação.");
  const f = cleanText(feedback.trim()).slice(0, 1000);
  if (!approve && f.length < 5) throw new DealError("Diga o que precisa mudar.");
  await db.update(deals).set({ scriptStatus: approve ? "APROVADO" : "AJUSTES", scriptFeedback: approve ? (f || null) : f, scriptUpdatedAt: new Date() }).where(eq(deals.id, d.id));
  await systemMessage(d.id, approve ? `✅ ${me.name} aprovou o roteiro.${f ? ` Observação: ${f}` : ""}` : `✏️ ${me.name} pediu ajustes no roteiro: ${f}`);
  await notify({ userId: d.influencerId, kind: "ENTREGA", dealId: d.id, link: link(d),
    title: approve ? "Roteiro aprovado! Pode publicar" : "A marca pediu ajustes no roteiro", body: f || `"${d.title}"`,
    email: { subject: approve ? `✅ Roteiro aprovado: "${d.title}"` : `✏️ Ajustes no roteiro de "${d.title}"`, paragraphs: [approve ? "A marca aprovou seu roteiro. Pode gravar e publicar!" : `A marca pediu: <i>${esc(f)}</i>`], cta: approve ? "Ver a parceria" : "Ajustar o roteiro" } });
  const { notifyAgencyOf } = await import("./agency");
  await notifyAgencyOf(d.influencerId, { title: approve ? "Roteiro aprovado" : "Marca pediu ajustes no roteiro", body: `"${d.title}"`, link: link(d), dealId: d.id });
}

// ============================================================
// PROVA DE RESULTADO: os números da publicação, com print das estatísticas
// ============================================================
export async function submitMetrics(d: Deal, me: CurrentUser, m: { reach: number; views: number; likes: number; comments: number; clicks: number; proofUrl: string | null }) {
  if (!["ENTREGUE", "CONCLUIDA"].includes(d.status)) throw new DealError("Os resultados são enviados depois da publicação.");
  if (!isInfluencer(d, me)) throw new DealError("Apenas o influenciador (ou a agência dele) envia os resultados.");
  const vals = [m.reach, m.views, m.likes, m.comments, m.clicks];
  if (vals.some((v) => !Number.isFinite(v) || v < 0 || v > 1e9)) throw new DealError("Números inválidos.");
  if (!m.reach && !m.views) throw new DealError("Informe pelo menos o alcance ou as visualizações.");
  await db.update(deals).set({
    metricsReach: m.reach, metricsViews: m.views, metricsLikes: m.likes, metricsComments: m.comments, metricsClicks: m.clicks,
    metricsProofUrl: m.proofUrl ?? d.metricsProofUrl, metricsSubmittedAt: new Date(),
  }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `📊 ${me.name} enviou os resultados: ${m.reach.toLocaleString("pt-BR")} de alcance, ${m.views.toLocaleString("pt-BR")} visualizações, ${m.clicks.toLocaleString("pt-BR")} cliques.`);
  await notify({ userId: d.brandId, kind: "ENTREGA", dealId: d.id, link: `/parcerias/${d.id}#resultados`, title: "Resultados da publi chegaram 📊", body: `"${d.title}": ${m.reach.toLocaleString("pt-BR")} de alcance` });
}

// ============================================================
// EMBAIXADOR: ciclo mensal automático (cláusula 8-A do contrato)
// ============================================================
async function createNextCycle(d: Deal) {
  const n = d.cycle + 1;
  const base = d.deadline && d.deadline > new Date() ? d.deadline : new Date();
  const deadline = new Date(base.getTime() + 30 * 86400_000);
  const text = `${d.contractText ?? ""}\n\nCICLO ${n} — renovação automática nos termos da cláusula 8-A, gerada em ${dateBR(new Date(), true)}. Novo prazo de publicação: ${dateBR(deadline)}.`;
  const hash = createHash("sha256").update(text).digest("hex");
  const meta = `Renovação automática (cláusula 8-A) do contrato ${d.id.slice(0, 8).toUpperCase()}, ciclo ${n}`;
  const now = new Date();
  const [next] = await db.insert(deals).values({
    influencerId: d.influencerId, brandId: d.brandId, campaignId: d.campaignId, createdById: d.brandId, repeatOfId: d.id,
    title: d.title.replace(/ · ciclo \d+$/, "") + ` · ciclo ${n}`, deliverables: d.deliverables, platform: d.platform, amount: d.amount, deadline,
    status: "AGUARDANDO_PAGAMENTO", contractText: text, contractHash: hash,
    influencerSignedAt: now, influencerSignMeta: meta, brandSignedAt: now, brandSignMeta: meta,
    agencyId: d.agencyId, agencyPct: d.agencyPct, paymentType: d.paymentType, barterDescription: d.barterDescription, barterValue: d.barterValue,
    scriptRequired: d.scriptRequired, recurring: true, cycle: n, offerId: d.offerId, addons: d.addons,
  }).returning();
  await systemMessage(next.id, `🔁 Ciclo ${n} da parceria mensal criado automaticamente (cláusula 8-A). A marca faz o depósito para começar.`);
  await systemMessage(d.id, `🔁 Parceria mensal: o ciclo ${n} já foi criado.`);
  await notify({ userId: d.brandId, kind: "PAGAMENTO", dealId: next.id, link: link(next), title: `Ciclo ${n} da parceria mensal: faça o depósito`, body: `"${d.title}"`,
    email: { subject: `🔁 Ciclo ${n}: "${d.title}"`, paragraphs: [`A parceria mensal com o influenciador renovou automaticamente (ciclo ${n}).`, `Faça o depósito de <b>${dealPrice(next)}</b> para ele começar a produzir. Se quiser parar, use "Encerrar renovação" na parceria.`], cta: "Fazer o depósito" } });
  await notify({ userId: d.influencerId, kind: "CONTRATO", dealId: next.id, link: link(next), title: `Parceria mensal renovada (ciclo ${n})`, body: "Assim que a marca depositar, você é avisado." });
}

export async function endRecurring(d: Deal, me: CurrentUser) {
  if (!isBrand(d, me) && !isInfluencer(d, me)) throw new DealError("Apenas as partes encerram a renovação.");
  if (!d.recurring || d.recurringEndedAt) throw new DealError("Esta parceria não está renovando.");
  await db.update(deals).set({ recurringEndedAt: new Date() }).where(eq(deals.id, d.id));
  await systemMessage(d.id, `⏹️ ${me.name} encerrou a renovação mensal. Este ciclo segue normalmente; não haverá próximo.`);
  await notify({ userId: otherSide(d, me), kind: "CONTRATO", dealId: d.id, link: link(d), title: `${me.name} encerrou a renovação mensal`, body: `"${d.title}"` });
}
