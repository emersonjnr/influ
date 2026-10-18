// LGPD na prática: "baixar meus dados" (portabilidade/acesso) e "excluir minha conta".
// Excluir = apagar ou tornar anônimo tudo que é pessoal. Contratos e transações ficam
// (obrigação legal/fiscal), mas passam a mostrar "Conta excluída" no lugar do nome.
import "server-only";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import {
  db, users, influencerProfiles, brandProfiles, agencyProfiles, offers, socialAccounts, posts, postLikes, postComments, follows, favorites,
  campaigns, deals, messages, transactions, reviews, portfolioItems, boosts, notifications, emailOutbox, passwordResets, agencyMembers,
  coupons, collabs, media, payments, payouts, brandProducts, hypes, distributedCampaigns,
} from "@/db";
import { DealError } from "./deals";

const ACTIVE = ["NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO", "ENTREGUE", "DISPUTA"] as const;

/** Tudo o que a Influ guarda sobre a pessoa, em JSON legível (sem senha e sem dados de terceiros além do necessário) */
export async function exportMyData(userId: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId), with: { influencer: true, brand: true, agency: true } });
  if (!u) throw new DealError("Conta não encontrada.");
  const { passwordHash: _omit, ...account } = u;
  const mine = or(eq(deals.brandId, userId), eq(deals.influencerId, userId));
  const [myOffers, nets, myPosts, myCampaigns, myDeals, myMessages, myTx, given, received, portfolio, myBoosts, notices, links, myCoupons, myCollabs, myPayments, myPayouts] = await Promise.all([
    u.influencer ? db.select().from(offers).where(eq(offers.influencerId, u.influencer.id)) : [],
    db.select({ rede: socialAccounts.platform, conta: socialAccounts.handle, link: socialAccounts.url, seguidores: socialAccounts.followers, verificada: socialAccounts.verified, numeros: socialAccounts.stats })
      .from(socialAccounts).where(eq(socialAccounts.userId, userId)),
    db.select().from(posts).where(eq(posts.authorId, userId)),
    u.brand ? db.select().from(campaigns).where(eq(campaigns.brandId, u.brand.id)) : [],
    db.select().from(deals).where(mine),
    db.select({ dealId: messages.dealId, text: messages.content, createdAt: messages.createdAt }).from(messages).where(eq(messages.senderId, userId)),
    db.select().from(transactions).where(eq(transactions.userId, userId)),
    db.select().from(reviews).where(eq(reviews.authorId, userId)),
    db.select().from(reviews).where(eq(reviews.targetId, userId)),
    db.select().from(portfolioItems).where(eq(portfolioItems.userId, userId)),
    db.select().from(boosts).where(eq(boosts.userId, userId)),
    db.select({ title: notifications.title, body: notifications.body, createdAt: notifications.createdAt }).from(notifications).where(eq(notifications.userId, userId)),
    db.select().from(agencyMembers).where(or(eq(agencyMembers.agencyId, userId), eq(agencyMembers.influencerId, userId))),
    db.select().from(coupons).where(or(eq(coupons.influencerId, userId), eq(coupons.brandId, userId))),
    db.select().from(collabs).where(eq(collabs.brandId, userId)),
    db.select({ id: payments.id, tipo: payments.kind, status: payments.status, valor: payments.value, criado: payments.createdAt, pago: payments.paidAt }).from(payments).where(eq(payments.userId, userId)),
    db.select({ id: payouts.id, status: payouts.status, valor: payouts.value, chave: payouts.pixKey, criado: payouts.createdAt }).from(payouts).where(eq(payouts.userId, userId)),
  ]);
  return {
    gerado_em: new Date().toISOString(),
    aviso: "Cópia dos seus dados pessoais na Influ (LGPD, art. 18). Valores em dinheiro estão em centavos.",
    conta: account, servicos: myOffers, redes: nets, publicacoes: myPosts, campanhas: myCampaigns, parcerias: myDeals,
    mensagens_enviadas: myMessages, transacoes: myTx, avaliacoes_feitas: given, avaliacoes_recebidas: received,
    portfolio, destaques: myBoosts, avisos: notices, vinculos_agencia: links, cupons: myCoupons, collabs: myCollabs, cobrancas: myPayments, saques: myPayouts,
    campanhas_distribuidas: await db.select().from(distributedCampaigns).where(eq(distributedCampaigns.brandId, userId)),
    produtos: u.brand ? await db.select().from(brandProducts).where(eq(brandProducts.brandId, u.brand.id)) : [],
    hypes_dados: await db.select({ para: hypes.targetUserId, em: hypes.createdAt }).from(hypes).where(eq(hypes.fromUserId, userId)),
    plano: { plano: u.plan, ate: u.planUntil, renovacao_automatica: u.planAutoRenew },
  };
}

/** O que impede a exclusão agora (lista vazia = pode excluir) */
export async function deletionBlockers(userId: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u) return ["Conta não encontrada."];
  const out: string[] = [];
  const [act] = await db.select({ n: sql<number>`count(*)::int` }).from(deals)
    .where(and(or(eq(deals.brandId, userId), eq(deals.influencerId, userId)), inArray(deals.status, [...ACTIVE])));
  if (act.n) out.push(`Você tem ${act.n} parceria${act.n > 1 ? "s" : ""} em andamento. Conclua ou cancele antes de excluir.`);
  if (u.balance > 0) out.push("Você ainda tem saldo na carteira. Faça o saque antes de excluir.");
  const [dist] = await db.select({ n: sql<number>`count(*)::int` }).from(distributedCampaigns).where(and(eq(distributedCampaigns.brandId, userId), eq(distributedCampaigns.open, true)));
  if (dist.n) out.push("Você tem campanha distribuída aberta. Encerre (a verba que sobrou volta para a carteira) antes de excluir.");
  const [pend] = await db.select({ n: sql<number>`count(*)::int` }).from(payouts).where(and(eq(payouts.userId, userId), eq(payouts.status, "PROCESSANDO")));
  if (pend.n) out.push("Você tem um saque em processamento. Espere ele cair antes de excluir.");
  if (u.role === "ADMIN") out.push("Contas de administrador não podem ser excluídas por aqui.");
  return out;
}

export async function deleteAccount(userId: string) {
  const blockers = await deletionBlockers(userId);
  if (blockers.length) throw new DealError(blockers[0]);
  const u = (await db.query.users.findFirst({ where: eq(users.id, userId), with: { influencer: true, brand: true } }))!;
  await db.transaction(async (tx) => {
    // some de buscas, vitrine e feed
    if (u.influencer) {
      await tx.update(offers).set({ active: false }).where(eq(offers.influencerId, u.influencer.id));
      await tx.update(influencerProfiles).set({ handle: "@excluido", bio: "", socialLinks: {}, audienceTopCity: null }).where(eq(influencerProfiles.id, u.influencer.id));
    }
    if (u.brand) {
      await tx.update(campaigns).set({ open: false }).where(eq(campaigns.brandId, u.brand.id));
      await tx.update(brandProfiles).set({ companyName: "Marca excluída", description: "", lookingFor: null, website: null, socialLinks: {}, apiKey: null }).where(eq(brandProfiles.id, u.brand.id));
    }
    await tx.update(collabs).set({ open: false }).where(eq(collabs.brandId, userId));
    await tx.update(agencyProfiles).set({ agencyName: "Agência excluída", description: "", website: null }).where(eq(agencyProfiles.userId, userId));
    await tx.update(agencyMembers).set({ status: "ENCERRADO", endedAt: new Date() })
      .where(and(or(eq(agencyMembers.agencyId, userId), eq(agencyMembers.influencerId, userId)), ne(agencyMembers.status, "ENCERRADO")));
    // conteúdo pessoal: apaga
    await tx.delete(posts).where(eq(posts.authorId, userId));
    await tx.delete(postLikes).where(eq(postLikes.userId, userId));
    await tx.delete(postComments).where(eq(postComments.userId, userId));
    await tx.delete(follows).where(or(eq(follows.followerId, userId), eq(follows.followingId, userId)));
    await tx.delete(favorites).where(or(eq(favorites.userId, userId), eq(favorites.targetUserId, userId)));
    await tx.delete(portfolioItems).where(eq(portfolioItems.userId, userId));
    await tx.delete(socialAccounts).where(eq(socialAccounts.userId, userId));
    await tx.delete(boosts).where(eq(boosts.userId, userId));
    await tx.delete(notifications).where(eq(notifications.userId, userId));
    await tx.delete(emailOutbox).where(eq(emailOutbox.userId, userId));
    await tx.delete(passwordResets).where(eq(passwordResets.userId, userId));
    await tx.delete(media).where(eq(media.ownerId, userId));
    // conta: anônima e sem login possível
    await tx.update(users).set({
      email: `excluido-${userId}@excluido.influ`, passwordHash: "!", name: "Conta excluída", avatarUrl: null, coverUrl: null,
      phone: null, whatsappOptIn: false, referralCode: null, pixKey: null, pixKeyType: null, deletedAt: new Date(), sessionVersion: sql`${users.sessionVersion} + 1`,
    }).where(eq(users.id, userId));
  });
}
