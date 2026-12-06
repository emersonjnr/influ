// Score de compatibilidade (0–100) entre o que a marca procura e o influencer.
// É um algoritmo transparente: cada critério soma pontos. Fácil de explicar
// para investidores e de ajustar com dados reais no futuro (ou trocar por ML).
import { TIERS } from "./constants";
import type { Tier } from "@/db/schema";

export type MatchTarget = {
  niches: string[]; platforms: string[]; state?: string | null; city?: string | null; tier?: Tier; budget?: number;
};
export type MatchCandidate = {
  niches: string[]; platforms: string[]; state?: string | null; city?: string | null; tier: Tier;
  rating: number; reviewsCount: number; engagementRate?: number; price?: number;
  /** perfil com foto: marcas confiam mais em quem mostra o rosto */
  hasPhoto?: boolean;
};

const overlap = (a: string[], b: string[]) =>
  a.length === 0 || b.length === 0 ? 0.5 : a.filter((x) => b.includes(x)).length / Math.min(a.length, b.length);

export function matchScore(t: MatchTarget, c: MatchCandidate) {
  let s = 0;
  s += 30 * overlap(t.niches, c.niches);                       // nicho: 30
  s += 20 * overlap(t.platforms, c.platforms);                 // plataforma: 20
  if (t.city && c.city && t.city.toLowerCase() === c.city.toLowerCase()) s += 15; // mesma cidade: 15
  else if (t.state && c.state === t.state) s += 10;            // mesmo estado: 10
  else if (!t.state) s += 7;
  if (t.tier) {                                                // nível: 10
    const d = Math.abs(TIERS.indexOf(t.tier) - TIERS.indexOf(c.tier));
    s += d === 0 ? 10 : d === 1 ? 5 : 0;
  } else s += 5;
  const trust = c.reviewsCount ? (c.rating / 5) * Math.min(1, c.reviewsCount / 5) : 0.4;
  s += 15 * trust;                                             // reputação: 15
  if (c.engagementRate != null) s += Math.min(10, c.engagementRate * 1.6); // engajamento: 10
  else s += 5;
  if (c.hasPhoto === false) s -= 8;                            // perfil sem foto: -8
  if (t.budget && c.price && c.price > t.budget) s -= 10;      // fora do orçamento
  return Math.max(0, Math.min(100, Math.round(s)));
}
