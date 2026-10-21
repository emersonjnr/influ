// PRIMEIROS PASSOS: o que cada tipo de conta precisa fazer para ter a primeira parceria.
// Cada passo é conferido no banco (não é "marcar como feito"): quando a pessoa faz, o passo se completa sozinho.
import "server-only";
import { and, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db, deals, offers, portfolioItems, campaigns, favorites, agencyMembers } from "@/db";
import type { CurrentUser } from "./auth";

export type Step = { key: string; title: string; why: string; href: string; cta: string; done: boolean; optional?: boolean };

const n = (q: Promise<{ n: number }[]>) => q.then((r) => r[0]?.n ?? 0);
const count = sql<number>`count(*)::int`;

export async function onboardingSteps(me: CurrentUser): Promise<Step[]> {
  if (me.role === "INFLUENCER" && me.influencer) {
    const p = me.influencer;
    const [nOffers, nPortfolio, nDeals] = await Promise.all([
      n(db.select({ n: count }).from(offers).where(and(eq(offers.influencerId, p.id), eq(offers.active, true)))),
      n(db.select({ n: count }).from(portfolioItems).where(eq(portfolioItems.userId, me.id))),
      n(db.select({ n: count }).from(deals).where(eq(deals.influencerId, me.id))),
    ]);
    if (p.seed) {
      // 🌱 Semente: primeiros passos sem parceria paga (ela abre sozinha ao chegar a 3.000 numa rede principal)
      const { challengeEntries, coupons, socialAccounts } = await import("@/db");
      const [nEntries, nCoupons, nVerified] = await Promise.all([
        n(db.select({ n: count }).from(challengeEntries).where(eq(challengeEntries.userId, me.id))),
        n(db.select({ n: count }).from(coupons).where(eq(coupons.influencerId, me.id))),
        n(db.select({ n: count }).from(socialAccounts).where(and(eq(socialAccounts.userId, me.id), eq(socialAccounts.verified, true)))),
      ]);
      return [
        { key: "foto", title: "Coloque uma foto sua", why: "Perfis com foto chamam mais atenção das marcas.", href: "/perfil", cta: "Adicionar foto", done: !!me.avatarUrl },
        { key: "bio", title: "Conte quem é seu público", why: "Quando você sair do Semente, a marca já vai te conhecer.", href: "/perfil", cta: "Escrever bio", done: p.bio.trim().length >= 40 && p.bio !== "Criador de conteúdo na Influ." },
        { key: "desafio", title: "Participe de um desafio", why: "Os destaques ganham selo no perfil e, às vezes, prêmio.", href: "/desafios", cta: "Ver desafios", done: nEntries > 0 },
        { key: "afiliado", title: "Pegue um cupom de afiliado", why: "Seu primeiro dinheiro na Influ: comissão a cada venda.", href: "/afiliados", cta: "Ver marcas", done: nCoupons > 0 },
        { key: "redes", title: "Conecte suas redes", why: "Os números sobem sozinhos e a promoção é automática.", href: "/perfil/redes", cta: "Conectar", done: nVerified > 0, optional: true },
      ];
    }
    return [
      { key: "foto", title: "Coloque uma foto sua", why: "Perfis com foto recebem muito mais propostas.", href: "/perfil", cta: "Adicionar foto", done: !!me.avatarUrl },
      { key: "bio", title: "Conte quem é seu público", why: "A marca quer saber com quem você fala e onde.", href: "/perfil", cta: "Escrever bio", done: p.bio.trim().length >= 40 && p.bio !== "Criador de conteúdo na Influ." },
      { key: "servico", title: "Publique seu primeiro serviço", why: "É o seu cardápio: a marca contrata com um clique.", href: "/anunciar", cta: "Criar serviço", done: nOffers > 0 },
      { key: "portfolio", title: "Mostre um trabalho no portfólio", why: "Um exemplo real vale mais que qualquer descrição.", href: "/perfil/portfolio", cta: "Adicionar trabalho", done: nPortfolio > 0 },
      { key: "proposta", title: "Candidate-se a uma campanha", why: "Marcas da sua região já estão procurando.", href: "/explorar?tab=campanhas", cta: "Ver campanhas", done: nDeals > 0 },
      { key: "whatsapp", title: "Receba avisos no WhatsApp", why: "Responder rápido aumenta suas chances.", href: "/perfil", cta: "Ativar", done: me.whatsappOptIn, optional: true },
    ];
  }
  if (me.role === "BRAND" && me.brand) {
    const b = me.brand;
    const [nCamp, nFav, nDeals] = await Promise.all([
      n(db.select({ n: count }).from(campaigns).where(eq(campaigns.brandId, b.id))),
      n(db.select({ n: count }).from(favorites).where(eq(favorites.userId, me.id))),
      n(db.select({ n: count }).from(deals).where(eq(deals.brandId, me.id))),
    ]);
    return [
      { key: "logo", title: "Coloque o logo da marca", why: "Criadores confiam mais em marcas que mostram a cara.", href: "/perfil", cta: "Adicionar logo", done: !!me.avatarUrl },
      { key: "sobre", title: "Diga que criador vocês procuram", why: "Ajuda a Influ a sugerir os perfis certos.", href: "/perfil", cta: "Preencher", done: (b.lookingFor ?? "").trim().length >= 20 },
      { key: "campanha", title: "Publique sua primeira campanha", why: "Os criadores do seu nível se candidatam até você.", href: "/anunciar", cta: "Criar campanha", done: nCamp > 0 },
      { key: "favoritos", title: "Salve criadores que você gostou", why: "Monte sua lista para comparar com calma.", href: "/explorar", cta: "Explorar criadores", done: nFav > 0 },
      { key: "proposta", title: "Mande sua primeira proposta", why: "O pagamento só sai depois que você aprovar a entrega.", href: "/explorar", cta: "Encontrar criador", done: nDeals > 0 },
    ];
  }
  if (me.role === "AGENCY") {
    const [invited, active, negotiate, split] = await Promise.all([
      n(db.select({ n: count }).from(agencyMembers).where(eq(agencyMembers.agencyId, me.id))),
      n(db.select({ n: count }).from(agencyMembers).where(and(eq(agencyMembers.agencyId, me.id), eq(agencyMembers.status, "ATIVO")))),
      n(db.select({ n: count }).from(agencyMembers).where(and(eq(agencyMembers.agencyId, me.id), eq(agencyMembers.status, "ATIVO"), eq(agencyMembers.canNegotiate, true)))),
      n(db.select({ n: count }).from(agencyMembers).where(and(eq(agencyMembers.agencyId, me.id), ne(agencyMembers.status, "ENCERRADO"), isNotNull(agencyMembers.splitAgreedAt)))),
    ]);
    return [
      { key: "convite", title: "Convide seu primeiro influenciador", why: "Mande o código da agência ou convide por e-mail.", href: "/agencia#convidar", cta: "Convidar", done: invited > 0 },
      { key: "aceite", title: "Tenha alguém no time", why: "O vínculo vale quando o influenciador aceita.", href: "/agencia#time", cta: "Ver time", done: active > 0 },
      { key: "negociar", title: "Peça permissão para negociar", why: "Com ela, vocês respondem as marcas pelo influenciador.", href: "/agencia#time", cta: "Ver permissões", done: negotiate > 0 },
      { key: "divisao", title: "Combine a divisão de valores", why: "A parte da agência sai automática a cada pagamento.", href: "/agencia#time", cta: "Propor divisão", done: split > 0 },
    ];
  }
  return [];
}

/** Mostra o card? Só enquanto houver passo obrigatório pendente e a pessoa não tiver fechado */
export async function onboardingFor(me: CurrentUser) {
  if (me.onboardingDismissedAt) return null;
  const steps = await onboardingSteps(me);
  const required = steps.filter((s) => !s.optional);
  if (!required.length || required.every((s) => s.done)) return null;
  return { steps, done: steps.filter((s) => s.done).length, total: steps.length };
}
