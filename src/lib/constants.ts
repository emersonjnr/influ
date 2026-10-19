// Regras de negócio centrais do Influ. Mude aqui e o app inteiro acompanha.
import type { Tier, DealStatus } from "@/db/schema";

export const TIERS: Tier[] = ["BRONZE", "PRATA", "OURO", "DIAMANTE"];

export const TIER_INFO: Record<Tier, { label: string; influencer: string; brand: string; color: string }> = {
  BRONZE:   { label: "Bronze",   influencer: "até 10 mil seguidores (regional/nano)", brand: "verba até R$ 5 mil/mês",       color: "tier-bronze" },
  PRATA:    { label: "Prata",    influencer: "10 mil a 100 mil (micro)",              brand: "verba de R$ 5 a 30 mil/mês",   color: "tier-prata" },
  OURO:     { label: "Ouro",     influencer: "100 mil a 1 milhão (médio)",            brand: "verba de R$ 30 a 150 mil/mês", color: "tier-ouro" },
  DIAMANTE: { label: "Diamante", influencer: "acima de 1 milhão (grande)",            brand: "verba acima de R$ 150 mil/mês", color: "tier-diamante" },
};

/** Nível do influencer pela quantidade de seguidores */
export function influencerTier(followers: number): Tier {
  if (followers >= 1_000_000) return "DIAMANTE";
  if (followers >= 100_000) return "OURO";
  if (followers >= 10_000) return "PRATA";
  return "BRONZE";
}

/** Nível da marca pela verba mensal (em centavos) */
export function brandTier(monthlyBudgetCents: number): Tier {
  const reais = monthlyBudgetCents / 100;
  if (reais >= 150_000) return "DIAMANTE";
  if (reais >= 30_000) return "OURO";
  if (reais >= 5_000) return "PRATA";
  return "BRONZE";
}

/** Níveis que um determinado nível pode enxergar: ele mesmo e os vizinhos.
 *  Assim a "marca do seu Zé" (Bronze) não chega na Diamante, e vice-versa. */
export function visibleTiers(tier: Tier): Tier[] {
  const i = TIERS.indexOf(tier);
  return TIERS.filter((_, j) => Math.abs(i - j) <= 1);
}
export function canInteract(a: Tier, b: Tier) {
  return visibleTiers(a).includes(b);
}

export const PLATFORMS = ["INSTAGRAM", "TIKTOK", "YOUTUBE", "KWAI", "X", "FACEBOOK", "THREADS", "PINTEREST", "LINKEDIN", "SNAPCHAT", "TWITCH", "KICK"] as const;
export const PLATFORM_LABEL: Record<string, string> = {
  INSTAGRAM: "Instagram", TIKTOK: "TikTok", YOUTUBE: "YouTube", KWAI: "Kwai", X: "X/Twitter", TWITCH: "Twitch",
  FACEBOOK: "Facebook", THREADS: "Threads", PINTEREST: "Pinterest", LINKEDIN: "LinkedIn", SNAPCHAT: "Snapchat", KICK: "Kick",
};
/** Plataformas de lives/streaming (aparecem agrupadas para quem faz transmissão) */
export const STREAM_PLATFORMS = ["TWITCH", "KICK", "YOUTUBE"] as const;

export const NICHES = [
  "moda", "beleza", "fitness", "gastronomia", "games", "tecnologia", "viagem", "maternidade",
  "humor", "finanças", "pets", "esportes", "música", "educação", "saúde", "casa e decoração", "automotivo", "lifestyle",
];

export const STATES = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export const STATUS_INFO: Record<DealStatus, { label: string; step: number; tone: string }> = {
  NEGOCIACAO:           { label: "Em negociação",          step: 1, tone: "neutral" },
  CONTRATO_PENDENTE:    { label: "Contrato p/ assinar",    step: 2, tone: "warn" },
  AGUARDANDO_PAGAMENTO: { label: "Aguardando depósito",    step: 3, tone: "warn" },
  EM_EXECUCAO:          { label: "Pago · em produção",     step: 4, tone: "info" },
  ENTREGUE:             { label: "Entregue · em revisão",  step: 5, tone: "info" },
  CONCLUIDA:            { label: "Concluída",              step: 6, tone: "ok" },
  DISPUTA:              { label: "Em disputa",             step: 5, tone: "bad" },
  CANCELADA:            { label: "Cancelada",              step: 0, tone: "bad" },
};

export const DEAL_STEPS = ["Negociação", "Contrato", "Depósito", "Produção", "Entrega", "Concluída"];

export const FEE_PERCENT = Number(process.env.PLATFORM_FEE_PERCENT ?? 10);
/** Dias que a marca tem para revisar a entrega antes da liberação automática */
export const AUTO_RELEASE_DAYS = 3;

export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
export function compact(n: number) {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
export function dateBR(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "—";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleString("pt-BR", withTime
    ? { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }
    : { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });
}

// ============================================================
// DESTAQUE PAGO — segunda fonte de receita (além da comissão)
// O preço acompanha o nível: aparecer no topo para marcas Diamante
// vale muito mais do que no feed regional Bronze.
// ============================================================
export const BOOST_PLANS = [
  { days: 7, label: "7 dias", base: 29_00 },
  { days: 15, label: "15 dias", base: 49_00 },
  { days: 30, label: "30 dias", base: 89_00 },
] as const;
export const BOOST_TIER_MULTIPLIER: Record<Tier, number> = { BRONZE: 1, PRATA: 2.5, OURO: 7, DIAMANTE: 20 };
/** Quantos destaques aparecem no topo de cada busca (o resto segue a ordem normal) */
export const BOOST_SLOTS = 3;

export function boostPrice(tier: Tier, days: number) {
  const plan = BOOST_PLANS.find((p) => p.days === days);
  if (!plan) throw new Error("Plano inválido");
  const reais = (plan.base * BOOST_TIER_MULTIPLIER[tier]) / 100;
  return (Math.round(reais / 10) * 10 - 1) * 100; // preço "comercial": termina em 9 (R$ 29, R$ 69, R$ 119...)
}

export const SOCIAL_FIELDS = [...PLATFORMS, "SITE"] as const;
export const SOCIAL_LABEL: Record<string, string> = { ...PLATFORM_LABEL, SITE: "Site" };

// ============================================================
// SERVIÇOS DE DIVULGAÇÃO (o "cardápio" do influenciador)
// ============================================================
export const OFFER_FORMATS = [
  "Vídeo curto", "Vídeo longo", "Post no feed", "Carrossel", "Stories", "Reels", "Live", "Menção em vídeo", "Combo",
] as const;
/** formatos de vídeo pedem duração */
export const VIDEO_FORMATS = ["Vídeo curto", "Vídeo longo", "Reels", "Live", "Menção em vídeo"];

export function formatDuration(sec: number | null | undefined) {
  if (!sec) return null;
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? `${m} min ${s} s` : `${m} min`;
}

// ============================================================
// AVALIAÇÃO POR CRITÉRIOS (nota final = média)
// ============================================================
export const REVIEW_CRITERIA: Record<"INFLUENCER" | "BRAND", { key: string; label: string }[]> = {
  // critérios usados quando a MARCA avalia o INFLUENCIADOR
  INFLUENCER: [
    { key: "qualidade", label: "Qualidade do conteúdo" },
    { key: "prazo", label: "Cumprimento do prazo" },
    { key: "comunicacao", label: "Comunicação" },
  ],
  // critérios usados quando o INFLUENCIADOR avalia a MARCA
  BRAND: [
    { key: "briefing", label: "Clareza do briefing" },
    { key: "aprovacao", label: "Agilidade na aprovação" },
    { key: "comunicacao", label: "Comunicação" },
  ],
};

// ============================================================
// ANTI-DESVIO: advertências por tentar negociar fora da Influ
// ============================================================
export const MAX_STRIKES = 3;          // na 3ª advertência o chat é bloqueado
export const CHAT_BLOCK_HOURS = 24;    // por quanto tempo

/** 8 -> "8 horas"; 48 -> "2 dias"; 36 -> "36 horas" */
export function formatHours(h: number) {
  if (h % 24 === 0) { const d = h / 24; return `${d} dia${d > 1 ? "s" : ""}`; }
  return `${h} hora${h > 1 ? "s" : ""}`;
}

/** Faixas etárias usadas no público do influenciador (gráfico e filtro) */
export const AGE_BANDS = ["13-17", "18-24", "25-34", "35-44", "45+"];

// ---------------- permuta ----------------
export const PAYMENT_LABEL: Record<string, string> = { DINHEIRO: "Dinheiro", PERMUTA: "Permuta", MISTO: "Dinheiro + permuta" };
export const BARTER_MIN_FEE = 500;               // taxa mínima da Influ numa permuta: R$ 5
export const BARTER_AUTO_CONFIRM_DAYS = 7;       // marca marcou "entregue" e o influenciador não respondeu: confirma sozinho
/** Comissão mínima por parceria em dinheiro: protege as parcerias pequenas, em que a taxa do Pix comeria tudo */
export const MIN_DEAL_FEE = 500; // R$ 5
/** Comissão da Influ sobre o valor em dinheiro: 10% com mínimo de R$ 5 (nunca mais que o próprio valor) */
export const platformFee = (amount: number) => (amount > 0 ? Math.min(amount, Math.max(MIN_DEAL_FEE, Math.round((amount * FEE_PERCENT) / 100))) : 0);
/** Taxa da Influ sobre a permuta (mesmo % da comissão, cobrada em dinheiro da marca no momento do acordo) */
export const barterFee = (value: number) => (value > 0 ? Math.max(BARTER_MIN_FEE, Math.round((value * FEE_PERCENT) / 100)) : 0);
/** Como mostrar o valor de uma parceria: "R$ 300", "Permuta R$ 200" ou "R$ 300 + permuta R$ 200" */
export function dealPrice(d: { amount: number; paymentType?: string | null; barterValue?: number | null }) {
  if (d.paymentType === "PERMUTA") return `Permuta ${brl(d.barterValue ?? 0)}`;
  if (d.paymentType === "MISTO") return `${brl(d.amount)} + permuta ${brl(d.barterValue ?? 0)}`;
  return brl(d.amount);
}

export const RESULTS_AFTER_DAYS = 7; // dias depois da entrega para pedir os números da publicação

/** "AAAA-MM-DDTHH:MM" no horário de Brasília, daqui a N minutos (para <input type="datetime-local">) */
export function nowLocalInput(plusMinutes = 0) {
  const d = new Date(Date.now() + plusMinutes * 60_000);
  return d.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo", hour12: false }).slice(0, 16).replace(" ", "T");
}

/** Mínimo de seguidores (somando as redes) para um criador entrar na Influ. Mude aqui ou com MIN_FOLLOWERS. */
export const MIN_FOLLOWERS = Number(process.env.MIN_FOLLOWERS ?? 1000);
