// ============================================================
// CAMPANHA DISTRIBUÍDA
//
// Para a marca grande (ou qualquer Marca Pro) que prefere dividir a verba entre MUITOS
// micro e pequenos criadores em vez de apostar tudo num só.
//
// Como funciona:
//  1. A marca define a verba por criador, quantas vagas, quais níveis e região podem entrar,
//     e assina UMA VEZ o termo de adesão. A verba total (vagas × valor) sai da carteira e fica
//     RESERVADA pela Influ.
//  2. Criadores que se encaixam entram (modo AUTO) ou se candidatam e a marca escolhe em lote
//     (modo MANUAL). Ao entrar, o criador assina o mesmo termo e a vaga JÁ COMEÇA PAGA:
//     vira uma parceria normal em "Pago · em produção", com o dinheiro retido.
//  3. Daí segue o fluxo de sempre (entrega, aprovação, liberação automática, disputa),
//     com um painel único para a marca aprovar entregas em lote e ver alcance e custo.
//  4. Encerrou: o que sobrou da verba (vagas não preenchidas) volta para a carteira da marca.
//
// A regra de níveis da BUSCA continua valendo: a marca Diamante não "garimpa" o Bronze um a um.
// Aqui é o criador que escolhe entrar numa oferta aberta para o nível dele.
// Menores de idade ficam de fora nesta versão (o contrato deles exige o responsável a cada vaga).
// ============================================================
import "server-only";
import { createHash } from "crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, users, deals, transactions, distributedCampaigns, distributedApplications, influencerProfiles, brandProfiles } from "@/db";
import type { DistributedCampaign, Tier } from "@/db/schema";
import type { CurrentUser } from "./auth";
import { DealError, systemMessage, approveDelivery } from "./deals";
import { notify } from "./notify";
import { cleanText } from "./moderation";
import { planLimits } from "./plans";
import { isMinor } from "./minors";
import { visibleUser } from "./visible";
import { ownProductIds, productsByIds, productLine } from "./products";
import { SEED_BLOCK } from "./seed-level";
import { AUTO_RELEASE_DAYS, FEE_PERCENT, MIN_DEAL_FEE, PLATFORM_LABEL, TIERS, TIER_INFO, tiersUpTo, brl, dateBR, platformFee } from "./constants";

export const DIST_LIMITS = { minSlots: 3, maxSlots: 500, minPerSlot: 5000, maxDeadline: 60 };
const LIVE = ["EM_EXECUCAO", "ENTREGUE", "DISPUTA", "CONCLUIDA"] as const;

export type DistInput = {
  title: string; summary: string; description: string; deliverables: string; platforms: string[]; niches: string[];
  productIds: string[]; amountPerSlot: number; slots: number; targetTiers: string[]; region: "BR" | "UF" | "CIDADE";
  approval: "AUTO" | "MANUAL"; deadlineDays: number; imageUrl: string | null;
};

// ---------------- termo de adesão ----------------
function adhesionText(dc: Pick<DistributedCampaign, "title" | "deliverables" | "platforms" | "amountPerSlot" | "deadlineDays" | "slots">,
  brand: { company: string; name: string; email: string }, products: { name: string; price: number | null }[],
  creator?: { name: string; handle: string; email: string }) {
  const fee = platformFee(dc.amountPerSlot);
  return `TERMO DE ADESÃO — CAMPANHA DISTRIBUÍDA "${dc.title}"
Intermediado pela plataforma Influ

CONTRATANTE (MARCA): ${brand.company}, representada por ${brand.name}, e-mail ${brand.email}.
CONTRATADO (CRIADOR): ${creator ? `${creator.name} (${creator.handle}), e-mail ${creator.email}` : "o criador de conteúdo que aderir a esta campanha pela plataforma"}.

1. OBJETO. Produção e publicação de conteúdo de divulgação da CONTRATANTE em ${dc.platforms.map((p) => PLATFORM_LABEL[p] ?? p).join(", ")}, conforme as entregas abaixo. Esta campanha tem ${dc.slots} vagas; cada adesão é um contrato individual e independente.

2. ENTREGAS.
${dc.deliverables}${products.length ? `\nProdutos da campanha:\n${products.map(productLine).join("\n")}` : ""}

3. PRAZO. Publicar em até ${dc.deadlineDays} dias contados da adesão. Sem publicação no prazo, a CONTRATANTE pode cancelar a vaga e o valor volta para ela.

4. VALOR E PAGAMENTO PROTEGIDO. ${brl(dc.amountPerSlot)} por criador, já depositados pela CONTRATANTE e RETIDOS pela Influ desde a adesão. Após a entrega, a CONTRATANTE tem ${AUTO_RELEASE_DAYS} dias para aprovar ou contestar; sem manifestação, o valor é liberado automaticamente. A Influ retém ${FEE_PERCENT}% (mínimo de ${brl(MIN_DEAL_FEE)}), ou seja ${brl(fee)}; o CONTRATADO recebe ${brl(dc.amountPerSlot - fee)}.

5. PUBLICIDADE. O conteúdo deve ser identificado como publicidade (#publi), conforme o CDC e o Guia de Publicidade por Influenciadores Digitais do CONAR, e ficar no ar por no mínimo 30 dias.

6. USO DE IMAGEM. A CONTRATANTE pode repostar o conteúdo em seus canais oficiais por 90 dias, com crédito ao CONTRATADO. Mídia paga depende de acordo adicional.

7. DISPUTAS. Em caso de contestação, a Influ analisa o histórico e decide pela liberação ou pelo estorno. Negociações fora da plataforma não são cobertas.

8. ACEITE ELETRÔNICO. A CONTRATANTE assinou este termo ao criar a campanha; o CONTRATADO assina ao aderir. Ambos os aceites ficam registrados com data, hora, IP e código de integridade (MP 2.200-2/2001, art. 10, §2º).`;
}
/** Modelo do termo para a marca ler antes de assinar */
export const termsPreview = (brand: { company: string; name: string; email: string }) =>
  adhesionText({ title: "(título da campanha)", deliverables: "(as entregas que você descrever)", platforms: ["INSTAGRAM"], amountPerSlot: 15000, deadlineDays: 10, slots: 20 }, brand, []);
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

// ---------------- criar ----------------
export async function createDistributed(me: CurrentUser, f: DistInput, meta: string) {
  if (me.role !== "BRAND" || !me.brand) throw new DealError("Apenas marcas criam campanhas distribuídas.");
  if (!planLimits(me).distributed) throw new DealError("A campanha distribuída é um recurso do plano Marca Pro.");
  const title = cleanText(f.title.trim()).slice(0, 100);
  if (title.length < 4) throw new DealError("Dê um título à campanha.");
  const deliverables = cleanText(f.deliverables.trim());
  if (deliverables.length < 5) throw new DealError("Descreva as entregas de cada criador.");
  if (!f.platforms.length) throw new DealError("Escolha pelo menos uma rede.");
  const tiers = f.targetTiers.filter((t) => (TIERS as string[]).includes(t));
  if (!tiers.length) throw new DealError("Escolha os níveis de criador que podem entrar.");
  const allowed = tiersUpTo(me.brand.tier);
  if (tiers.some((t) => !allowed.includes(t as Tier))) throw new DealError(`Sua marca é nível ${TIER_INFO[me.brand.tier].label}: dá para chamar criadores ${allowed.map((t) => TIER_INFO[t].label).join(", ")}.`);
  if (!(f.slots >= DIST_LIMITS.minSlots && f.slots <= DIST_LIMITS.maxSlots)) throw new DealError(`De ${DIST_LIMITS.minSlots} a ${DIST_LIMITS.maxSlots} vagas.`);
  if (f.amountPerSlot < DIST_LIMITS.minPerSlot) throw new DealError(`Valor mínimo de ${brl(DIST_LIMITS.minPerSlot)} por criador.`);
  const deadlineDays = Math.max(3, Math.min(DIST_LIMITS.maxDeadline, Math.round(f.deadlineDays) || 10));
  const productIds = await ownProductIds(me.brand.id, f.productIds);
  const products = await productsByIds(productIds);
  const funded = f.slots * f.amountPerSlot;
  const base = { title, deliverables, platforms: f.platforms, amountPerSlot: f.amountPerSlot, deadlineDays, slots: f.slots };
  const text = adhesionText(base, { company: me.brand.companyName, name: me.name, email: me.email }, products);

  return db.transaction(async (tx) => {
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${funded}` })
      .where(and(eq(users.id, me.id), sql`${users.balance} >= ${funded}`)).returning({ id: users.id });
    if (!ok.length) throw new DealError(`Saldo insuficiente: a verba total é ${brl(funded)} (${f.slots} × ${brl(f.amountPerSlot)}). Adicione saldo na Carteira.`);
    const [dc] = await tx.insert(distributedCampaigns).values({
      brandId: me.id, ...base, summary: cleanText(f.summary).slice(0, 200) || null, description: cleanText(f.description.trim()),
      niches: f.niches, productIds, imageUrl: f.imageUrl, targetTiers: tiers,
      state: f.region === "BR" ? null : me.state, city: f.region === "CIDADE" ? me.city : null,
      approval: f.approval === "MANUAL" ? "MANUAL" : "AUTO", funded, contractText: text, contractHash: sha(text),
      brandSignedAt: new Date(), brandSignMeta: meta.slice(0, 300),
    }).returning();
    await tx.insert(transactions).values({ userId: me.id, type: "RETENCAO", amount: -funded, description: `Verba reservada: campanha distribuída "${title}" (${f.slots} vagas)` });
    return dc;
  });
}

// ---------------- leitura ----------------
export async function getDistributed(id: string) {
  const dc = await db.query.distributedCampaigns.findFirst({ where: eq(distributedCampaigns.id, id) });
  if (!dc) return null;
  const [brand, products, members, apps] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, dc.brandId), with: { brand: true } }),
    productsByIds(dc.productIds),
    db.select({
      dealId: deals.id, status: deals.status, influencerId: users.id, name: users.name, avatarUrl: users.avatarUrl, city: users.city, state: users.state,
      handle: influencerProfiles.handle, tier: influencerProfiles.tier, followers: influencerProfiles.followers,
      deadline: deals.deadline, deliveryUrl: deals.deliveryUrl, reach: deals.metricsReach, views: deals.metricsViews, createdAt: deals.createdAt,
    }).from(deals).innerJoin(users, eq(users.id, deals.influencerId)).innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
      .where(eq(deals.distributedId, id)).orderBy(desc(deals.createdAt)),
    db.select({ a: distributedApplications, name: users.name, avatarUrl: users.avatarUrl, handle: influencerProfiles.handle, tier: influencerProfiles.tier, followers: influencerProfiles.followers, city: users.city, state: users.state })
      .from(distributedApplications).innerJoin(users, eq(users.id, distributedApplications.influencerId)).innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
      .where(eq(distributedApplications.distributedId, id)).orderBy(asc(distributedApplications.createdAt)),
  ]);
  const created = members.length; // cada vaga criada já tirou o valor da verba (cancelamentos voltam direto para a carteira)
  const active = members.filter((m) => m.status !== "CANCELADA");
  const by = (s: string) => members.filter((m) => m.status === s).length;
  const stats = {
    filled: active.length, created, left: Math.max(0, dc.slots - created),
    producing: by("EM_EXECUCAO"), delivered: by("ENTREGUE"), done: by("CONCLUIDA"), disputes: by("DISPUTA"), canceled: by("CANCELADA"),
    spent: by("CONCLUIDA") * dc.amountPerSlot,
    pool: Math.max(0, dc.funded - created * dc.amountPerSlot - dc.refunded),
    reach: active.reduce((a, m) => a + (m.reach ?? 0), 0), views: active.reduce((a, m) => a + (m.views ?? 0), 0),
    pending: apps.filter((x) => x.a.status === "PENDENTE").length,
  };
  return { dc, brand: brand!, products, members, apps, stats };
}
export type DistFull = NonNullable<Awaited<ReturnType<typeof getDistributed>>>;

/** Pode entrar? Devolve o motivo quando não pode (para mostrar na tela) */
export function eligibility(dc: DistributedCampaign, me: { role: string; birthDate: string | null; city: string | null; state: string | null; influencer?: { tier: Tier; seed?: boolean } | null }) {
  if (me.role !== "INFLUENCER" || !me.influencer) return "Só criadores de conteúdo entram em campanhas distribuídas.";
  if (me.influencer.seed) return SEED_BLOCK();
  if (!dc.open) return "Esta campanha foi encerrada.";
  if (isMinor(me)) return "Nesta versão, campanhas distribuídas são só para maiores de 18 anos. Campanhas normais seguem liberadas com o seu responsável.";
  if (!dc.targetTiers.includes(me.influencer.tier)) return `Esta campanha é para criadores ${dc.targetTiers.map((t) => TIER_INFO[t as Tier].label).join(", ")}.`;
  if (dc.state && me.state !== dc.state) return `Esta campanha é só para criadores de ${dc.city ? `${dc.city}/` : ""}${dc.state}.`;
  if (dc.city && (me.city ?? "").localeCompare(dc.city, "pt-BR", { sensitivity: "base" }) !== 0) return `Esta campanha é só para criadores de ${dc.city}/${dc.state}.`;
  return null;
}

/** Campanhas distribuídas abertas em que o criador pode entrar */
export async function openForCreator(me: CurrentUser, limit = 20) {
  if (!me.influencer) return [];
  const rows = await db.select({ dc: distributedCampaigns, company: brandProfiles.companyName, avatarUrl: users.avatarUrl,
    used: sql<number>`(select count(*)::int from ${deals} where ${deals.distributedId} = ${distributedCampaigns.id})` })
    .from(distributedCampaigns).innerJoin(users, eq(users.id, distributedCampaigns.brandId)).innerJoin(brandProfiles, eq(brandProfiles.userId, users.id))
    .where(and(eq(distributedCampaigns.open, true), visibleUser(), sql`${me.influencer.tier} = any(${distributedCampaigns.targetTiers})`))
    .orderBy(desc(distributedCampaigns.createdAt)).limit(60);
  return rows.filter((r) => r.used < r.dc.slots && !eligibility(r.dc, me)).slice(0, limit)
    .map((r) => ({ ...r.dc, company: r.company, brandAvatar: r.avatarUrl, left: r.dc.slots - r.used }));
}
export type DistCard = Awaited<ReturnType<typeof openForCreator>>[number];

export async function listMine(brandUserId: string) {
  return db.select({ dc: distributedCampaigns,
    used: sql<number>`(select count(*)::int from ${deals} where ${deals.distributedId} = ${distributedCampaigns.id})`,
    done: sql<number>`(select count(*)::int from ${deals} where ${deals.distributedId} = ${distributedCampaigns.id} and ${deals.status} = 'CONCLUIDA')`,
    pending: sql<number>`(select count(*)::int from ${distributedApplications} where ${distributedApplications.distributedId} = ${distributedCampaigns.id} and ${distributedApplications.status} = 'PENDENTE')` })
    .from(distributedCampaigns).where(eq(distributedCampaigns.brandId, brandUserId)).orderBy(desc(distributedCampaigns.createdAt));
}

// ---------------- entrar / candidatar ----------------
/** Cria a vaga (parceria já paga) dentro de uma transação que trava a campanha: nunca passa do número de vagas */
async function createSlot(dcId: string, influencerId: string, meta: string) {
  const inf = await db.query.users.findFirst({ where: eq(users.id, influencerId), with: { influencer: true } });
  if (!inf?.influencer) throw new DealError("Perfil não encontrado.");
  const deal = await db.transaction(async (tx) => {
    await tx.execute(sql`select id from distributed_campaigns where id = ${dcId} for update`);
    const dc = await tx.query.distributedCampaigns.findFirst({ where: eq(distributedCampaigns.id, dcId) });
    if (!dc || !dc.open) throw new DealError("Esta campanha foi encerrada.");
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(deals).where(eq(deals.distributedId, dcId));
    if (n >= dc.slots) throw new DealError("As vagas acabaram. Fique de olho nas próximas!");
    const dup = await tx.query.deals.findFirst({ where: and(eq(deals.distributedId, dcId), eq(deals.influencerId, influencerId)) });
    if (dup) throw new DealError("Você já está nesta campanha.");
    const brand = await tx.query.users.findFirst({ where: eq(users.id, dc.brandId), with: { brand: true } });
    const products = await productsByIds(dc.productIds);
    const text = adhesionText(dc, { company: brand!.brand?.companyName ?? brand!.name, name: brand!.name, email: brand!.email }, products,
      { name: inf.name, handle: inf.influencer!.handle, email: inf.email });
    const now = new Date();
    const [d] = await tx.insert(deals).values({
      influencerId, brandId: dc.brandId, createdById: influencerId, distributedId: dc.id,
      title: dc.title, deliverables: [dc.deliverables, ...(products.length ? ["Produtos:", ...products.map(productLine)] : [])].join("\n"),
      platform: dc.platforms[0], amount: dc.amountPerSlot, deadline: new Date(now.getTime() + dc.deadlineDays * 86400_000),
      contractText: text, contractHash: sha(text), brandSignedAt: dc.brandSignedAt, brandSignMeta: `termo de adesão · ${dc.brandSignMeta ?? ""}`.slice(0, 300),
      influencerSignedAt: now, influencerSignMeta: meta.slice(0, 300), escrowAmount: dc.amountPerSlot, paidAt: now, status: "EM_EXECUCAO",
    }).returning();
    return d;
  });
  await systemMessage(deal.id, `🧩 Vaga da campanha distribuída "${deal.title}". O termo de adesão foi assinado pelas duas partes e ${brl(deal.amount)} já estão RETIDOS pela Influ. Publique até ${dateBR(deal.deadline)} e envie o link aqui para receber.`);
  await notify({ userId: influencerId, kind: "PAGAMENTO", dealId: deal.id, link: `/parcerias/${deal.id}`,
    title: "Você entrou na campanha! Pagamento garantido", body: `${brl(deal.amount)} retidos para "${deal.title}". Publique até ${dateBR(deal.deadline)}.` });
  await notify({ userId: deal.brandId, kind: "PROPOSTA", group: true, link: `/distribuidas/${deal.distributedId}`,
    title: `Novos criadores na campanha "${deal.title}"`, body: `${inf.name} entrou numa vaga.` });
  return deal;
}

export async function join(me: CurrentUser, id: string, meta: string, message: string) {
  const dc = await db.query.distributedCampaigns.findFirst({ where: eq(distributedCampaigns.id, id) });
  if (!dc) throw new DealError("Campanha não encontrada.");
  const why = eligibility(dc, me);
  if (why) throw new DealError(why);
  if (dc.approval === "AUTO") return { deal: await createSlot(id, me.id, meta) };
  const [app] = await db.insert(distributedApplications).values({ distributedId: id, influencerId: me.id, message: cleanText(message.trim()).slice(0, 500) || null })
    .onConflictDoNothing().returning();
  if (!app) throw new DealError("Você já se candidatou a esta campanha.");
  await notify({ userId: dc.brandId, kind: "PROPOSTA", group: true, link: `/distribuidas/${id}`, title: `Candidatos na campanha "${dc.title}"`, body: `${me.name} quer uma vaga.` });
  return { application: app };
}

async function ownerOf(me: CurrentUser, id: string) {
  const dc = await db.query.distributedCampaigns.findFirst({ where: eq(distributedCampaigns.id, id) });
  if (!dc || (dc.brandId !== me.id && me.role !== "ADMIN")) throw new DealError("Campanha não encontrada.");
  return dc;
}

/** Modo MANUAL: a marca aprova vários candidatos de uma vez (até acabarem as vagas) */
export async function approveApplications(me: CurrentUser, id: string, appIds: string[], meta: string) {
  await ownerOf(me, id);
  const apps = appIds.length ? await db.select().from(distributedApplications)
    .where(and(eq(distributedApplications.distributedId, id), eq(distributedApplications.status, "PENDENTE"), inArray(distributedApplications.id, appIds))) : [];
  let ok = 0; const skipped: string[] = [];
  for (const a of apps) {
    try {
      const d = await createSlot(id, a.influencerId, `aprovado pela marca · ${meta}`);
      await db.update(distributedApplications).set({ status: "APROVADA", dealId: d.id }).where(eq(distributedApplications.id, a.id)); ok++;
    } catch (e) { skipped.push((e as Error).message); if (/vagas acabaram/.test((e as Error).message)) break; }
  }
  return { ok, skipped };
}
export async function rejectApplications(me: CurrentUser, id: string, appIds: string[]) {
  await ownerOf(me, id);
  if (!appIds.length) return 0;
  const r = await db.update(distributedApplications).set({ status: "RECUSADA" })
    .where(and(eq(distributedApplications.distributedId, id), eq(distributedApplications.status, "PENDENTE"), inArray(distributedApplications.id, appIds))).returning();
  for (const a of r) await notify({ userId: a.influencerId, kind: "CANCELADA", link: `/distribuidas/${id}`, title: "Sua candidatura não foi escolhida desta vez", body: "Continue de olho: novas campanhas aparecem toda semana." });
  return r.length;
}

/** Aprova de uma vez todas as entregas enviadas (libera o pagamento de cada criador) */
export async function approveAllDelivered(me: CurrentUser, id: string) {
  await ownerOf(me, id);
  const list = await db.select().from(deals).where(and(eq(deals.distributedId, id), eq(deals.status, "ENTREGUE")));
  for (const d of list) await approveDelivery(d, me);
  return list.length;
}

/** Vaga sem publicação depois do prazo: a marca cancela e o valor volta para a carteira */
export async function cancelLateSlot(me: CurrentUser, id: string, dealId: string) {
  await ownerOf(me, id);
  const d = await db.query.deals.findFirst({ where: and(eq(deals.id, dealId), eq(deals.distributedId, id)) });
  if (!d || d.status !== "EM_EXECUCAO") throw new DealError("Só dá para cancelar vagas que ainda não entregaram.");
  if (!d.deadline || d.deadline > new Date()) throw new DealError(`O prazo desta vaga vai até ${dateBR(d.deadline)}. Depois disso, se não houver entrega, você pode cancelar.`);
  await db.transaction(async (tx) => {
    const done = await tx.update(deals).set({ status: "CANCELADA", escrowAmount: 0, completedAt: new Date() })
      .where(and(eq(deals.id, d.id), eq(deals.status, "EM_EXECUCAO"))).returning({ id: deals.id });
    if (!done.length) return;
    await tx.update(users).set({ balance: sql`${users.balance} + ${d.escrowAmount}` }).where(eq(users.id, d.brandId));
    await tx.insert(transactions).values({ userId: d.brandId, dealId: d.id, type: "ESTORNO", amount: d.escrowAmount, description: `Vaga sem entrega no prazo: ${d.title}` });
  });
  await systemMessage(d.id, `↩️ O prazo acabou sem publicação. A marca cancelou a vaga e ${brl(d.escrowAmount)} voltaram para ela.`);
  await notify({ userId: d.influencerId, kind: "CANCELADA", dealId: d.id, link: `/parcerias/${d.id}`, title: "Vaga cancelada por prazo", body: `"${d.title}": o prazo acabou sem publicação.` });
}

/** Encerrar: ninguém mais entra e o que sobrou da verba volta para a carteira */
export async function closeDistributed(me: CurrentUser, id: string) {
  await ownerOf(me, id);
  const refund = await db.transaction(async (tx) => {
    await tx.execute(sql`select id from distributed_campaigns where id = ${id} for update`);
    const dc = await tx.query.distributedCampaigns.findFirst({ where: eq(distributedCampaigns.id, id) });
    if (!dc?.open) throw new DealError("A campanha já está encerrada.");
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(deals).where(eq(deals.distributedId, id));
    const left = Math.max(0, dc.funded - n * dc.amountPerSlot - dc.refunded);
    await tx.update(distributedCampaigns).set({ open: false, closedAt: new Date(), refunded: dc.refunded + left }).where(eq(distributedCampaigns.id, id));
    if (left > 0) {
      await tx.update(users).set({ balance: sql`${users.balance} + ${left}` }).where(eq(users.id, dc.brandId));
      await tx.insert(transactions).values({ userId: dc.brandId, type: "ESTORNO", amount: left, description: `Sobra da campanha distribuída "${dc.title}" (${dc.slots - n} vagas não usadas)` });
    }
    await tx.update(distributedApplications).set({ status: "RECUSADA" }).where(and(eq(distributedApplications.distributedId, id), eq(distributedApplications.status, "PENDENTE")));
    return left;
  });
  return refund;
}

export { LIVE as DIST_LIVE_STATUSES };
export const tierLabels = (ts: string[]) => ts.map((t) => TIER_INFO[t as Tier]?.label ?? t).join(", ");
