// ============================================================
// PLANOS: o que cada conta enxerga e faz (Grátis x Pro), por tipo de conta.
//
// Princípios (bons para explicar a investidor):
//  1. A COMISSÃO É IGUAL PARA TODOS (10%). O plano compra FERRAMENTAS e VOLUME,
//     não vantagem na negociação. Ninguém "paga para ganhar" uma parceria.
//  2. O Grátis é útil de verdade: dá para fechar parcerias e receber sem pagar nada.
//     É ele que traz volume (e a comissão vem do volume).
//  3. O Pro tira os limites de quem já usa muito: quem usa muito é quem mais fecha.
//  4. O hype da comunidade é igual para todos (não se compra popularidade).
//
// Tudo que o app limita passa por planLimits(): mude aqui e o app inteiro acompanha.
// A mensalidade sai do saldo da carteira (no modo real, o saldo entra por Pix).
// ============================================================
import type { Tier } from "@/db/schema";

export type PlanId = "GRATIS" | "PRO";
export type PlanRole = "INFLUENCER" | "BRAND";

export const PLAN_PRICE: Record<PlanRole, number> = { INFLUENCER: 29_90, BRAND: 99_00 }; // centavos por mês
export const PLAN_DAYS = 30;
/** Desconto do Pro na compra de destaque */
export const PRO_BOOST_DISCOUNT = 0.2;

export type Limits = {
  dailyStarts: number;        // candidaturas (criador) ou propostas (marca) novas por dia
  activeOffers: number;       // serviços ativos ao mesmo tempo (criador)
  portfolio: number;          // itens no portfólio
  openCampaigns: number;      // campanhas abertas ao mesmo tempo (marca)
  favorites: number;          // perfis salvos
  aiTexts: number;            // textos melhorados pela IA por dia
  peerInvites: number;        // convites de collab para outros criadores, por semana
  products: number;           // produtos no catálogo da marca
  distributed: boolean;       // criar campanha distribuída (uma verba para muitos criadores, do nível da marca para baixo)
  schedule: boolean;          // agendar campanhas
  fullAudience: boolean;      // ver o público completo dos criadores (faixas etárias, cidade, engajamento)
  whoSaved: boolean;          // ver QUEM salvou seu perfil (o grátis vê só o número)
  proBadge: boolean;
  boostDiscount: number;
};

const BASE: Limits = {
  dailyStarts: 5, activeOffers: 3, portfolio: 6, openCampaigns: 2, favorites: 20, aiTexts: 3, peerInvites: 2, products: 10,
  schedule: false, fullAudience: false, whoSaved: false, proBadge: false, boostDiscount: 0, distributed: false,
};

export const LIMITS: Record<PlanRole, Record<PlanId, Limits>> = {
  INFLUENCER: {
    GRATIS: { ...BASE, dailyStarts: 5 },
    PRO: { ...BASE, dailyStarts: 15, activeOffers: 20, portfolio: 30, favorites: 500, aiTexts: 30, peerInvites: 10, whoSaved: true, proBadge: true, boostDiscount: PRO_BOOST_DISCOUNT },
  },
  BRAND: {
    GRATIS: { ...BASE, dailyStarts: 15 },
    PRO: { ...BASE, dailyStarts: 50, openCampaigns: 20, products: 500, favorites: 500, aiTexts: 30, schedule: true, fullAudience: true, whoSaved: true, proBadge: true, boostDiscount: PRO_BOOST_DISCOUNT, distributed: true },
  },
};
/** Admin e agência não têm limite de plano */
const UNLIMITED: Limits = {
  dailyStarts: 0, activeOffers: 999, portfolio: 999, openCampaigns: 999, favorites: 9999, aiTexts: 999, peerInvites: 0, products: 9999,
  schedule: true, fullAudience: true, whoSaved: true, proBadge: false, boostDiscount: 0, distributed: true,
};

type PlanUser = { role: string; plan?: string | null; planUntil?: Date | null };

/** Plano que vale AGORA (Pro vencido volta a ser Grátis sozinho) */
export function activePlan(u: PlanUser): PlanId {
  return u.plan === "PRO" && u.planUntil && u.planUntil > new Date() ? "PRO" : "GRATIS";
}
export const isPro = (u: PlanUser) => activePlan(u) === "PRO";

export function planLimits(u: PlanUser): Limits {
  if (u.role !== "INFLUENCER" && u.role !== "BRAND") return UNLIMITED;
  return LIMITS[u.role][activePlan(u)];
}

export const planName = (u: PlanUser) => (isPro(u) ? (u.role === "BRAND" ? "Marca Pro" : "Criador Pro") : "Grátis");

// ------------------------------------------------------------
// Tabela de comparação (página /planos e pitch)
// ------------------------------------------------------------
export type Row = { label: string; hint?: string; free: string | boolean; pro: string | boolean };
const n = (v: number) => (v >= 500 ? "Ilimitado" : String(v));

export function comparison(role: PlanRole): Row[] {
  const f = LIMITS[role].GRATIS, p = LIMITS[role].PRO;
  const common: Row[] = [
    { label: "Comissão por parceria fechada", hint: "Igual para todos. O plano não dá vantagem na negociação.", free: "10% (mín. R$ 5)", pro: "10% (mín. R$ 5)" },
    { label: "Contrato digital e pagamento protegido", free: true, pro: true },
    { label: "Chat com filtro anti-golpe", free: true, pro: true },
    { label: "Hypes da comunidade por semana", hint: "Igual para todos: popularidade não se compra.", free: "3", pro: "3" },
  ];
  if (role === "INFLUENCER") return [
    ...common,
    { label: "Candidaturas novas por dia", free: n(f.dailyStarts), pro: n(p.dailyStarts) },
    { label: "Serviços ativos na vitrine", free: n(f.activeOffers), pro: n(p.activeOffers) },
    { label: "Trabalhos no portfólio", free: n(f.portfolio), pro: n(p.portfolio) },
    { label: "Textos melhorados pela IA por dia", free: n(f.aiTexts), pro: n(p.aiTexts) },
    { label: "Convites de collab para outros criadores (semana)", free: n(f.peerInvites), pro: n(p.peerInvites) },
    { label: "Ver quais marcas salvaram seu perfil", hint: "No grátis você vê só o número.", free: false, pro: true },
    { label: "Selo Pro no perfil", free: false, pro: true },
    { label: "Desconto no destaque pago", free: false, pro: `${p.boostDiscount * 100}%` },
  ];
  return [
    ...common,
    { label: "Propostas novas por dia", free: n(f.dailyStarts), pro: n(p.dailyStarts) },
    { label: "Campanhas abertas ao mesmo tempo", free: n(f.openCampaigns), pro: n(p.openCampaigns) },
    { label: "Agendar campanha para publicar depois", free: false, pro: true },
    { label: "Divulgação em escala (várias vagas)", hint: "Uma verba dividida entre dezenas de micro e pequenos criadores, do nível da marca para baixo. Eventos em grupo seguem liberados no Grátis.", free: false, pro: true },
    { label: "Produtos no catálogo da marca", hint: "Escolha os produtos ao criar campanhas e permutas.", free: n(f.products), pro: n(p.products) },
    { label: "Público completo dos criadores", hint: "Faixas etárias, cidade principal e engajamento. No grátis: resumo.", free: "Resumo", pro: "Completo" },
    { label: "Perfis salvos nos favoritos", free: n(f.favorites), pro: n(p.favorites) },
    { label: "Textos melhorados pela IA por dia", free: n(f.aiTexts), pro: n(p.aiTexts) },
    { label: "Ver quais criadores salvaram sua marca", free: false, pro: true },
    { label: "Selo Marca Pro", free: false, pro: true },
    { label: "Desconto no destaque pago", free: false, pro: `${p.boostDiscount * 100}%` },
  ];
}

/** Para quem o nível (Bronze…Diamante) é diferente do plano: nível = tamanho; plano = ferramentas */
export const TIER_VS_PLAN = "O nível (Bronze, Prata, Ouro, Diamante) mostra o TAMANHO da conta e define quem enxerga quem. O plano (Grátis ou Pro) define as FERRAMENTAS. Um Bronze Pro continua vendo só Bronze e Prata.";
export type { Tier };
