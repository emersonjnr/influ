// ============================================================
// PÚBLICO DO CRIADOR (gênero, idade, cidade) e engajamento
//
// Três origens, da menos para a mais confiável:
//  - MANUAL:    o criador digitou no perfil
//  - PRINT:     a IA leu prints da tela "Público" do Instagram (o print fica guardado e o admin confere)
//  - INSTAGRAM: API oficial (permissão instagram_business_manage_insights), atualizada todo dia
// Quando a origem é INSTAGRAM, o print e a edição manual ficam travados.
// ============================================================
import "server-only";
import { eq } from "drizzle-orm";
import { db, influencerProfiles } from "@/db";
import { AGE_BANDS } from "./constants";

export type AudienceSource = "MANUAL" | "PRINT" | "INSTAGRAM";

/** Público já normalizado, em % inteiros */
export type AudienceData = {
  femalePct: number | null;
  ages: Record<string, number>;           // nas faixas do Influ (AGE_BANDS)
  topCity: string | null;                 // "São Vicente (32%)"
};

const clampPct = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) && v >= 0 ? Math.min(100, Math.round(v)) : null;
};

/** Faixas do Instagram (13-17 … 65+) → faixas do Influ (13-17, 18-24, 25-34, 35-44, 45+) */
export function toInfluBands(ages: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [band, raw] of Object.entries(ages ?? {})) {
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) continue;
    const b = band.replace(/\s/g, "").replace("–", "-");
    const key = AGE_BANDS.includes(b) ? b : /^(45|55|65)/.test(b) ? "45+" : null;
    if (key) out[key] = (out[key] ?? 0) + v;
  }
  for (const k of Object.keys(out)) out[k] = Math.min(100, Math.round(out[k]));
  return out;
}

/** Contagens absolutas (como a API devolve) → porcentagens */
export function countsToPct(counts: Record<string, number>): Record<string, number> {
  const total = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
  if (!total) return {};
  return Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, ((Number(v) || 0) * 100) / total]));
}

/** Confere se o que foi lido faz sentido (evita gravar lixo) */
export function sane(a: AudienceData): boolean {
  const sum = Object.values(a.ages).reduce((x, y) => x + y, 0);
  const agesOk = sum === 0 || (sum >= 85 && sum <= 115);
  return agesOk && (a.femalePct != null || sum > 0 || a.topCity != null);
}

export function normalize(raw: { femalePct?: unknown; ages?: Record<string, number>; topCity?: unknown; topCityPct?: unknown }): AudienceData {
  const city = typeof raw.topCity === "string" && raw.topCity.trim() ? raw.topCity.trim().slice(0, 60) : null;
  const cityPct = clampPct(raw.topCityPct);
  return {
    femalePct: clampPct(raw.femalePct),
    ages: toInfluBands(raw.ages ?? {}),
    topCity: city ? (cityPct ? `${city} (${cityPct}%)` : city) : null,
  };
}

/** Grava o público no perfil (campos derivados iguais aos do formulário manual) */
export async function saveAudience(profileId: string, a: AudienceData, source: AudienceSource, extra: { proofUrls?: string[] } = {}) {
  const topAge = Object.entries(a.ages).sort((x, y) => y[1] - x[1])[0]?.[0];
  await db.update(influencerProfiles).set({
    ...(a.femalePct != null ? {
      audienceFemalePct: a.femalePct,
      audienceGender: a.femalePct >= 50 ? `${a.femalePct}% mulheres` : `${100 - a.femalePct}% homens`,
    } : {}),
    ...(Object.keys(a.ages).length ? { audienceAges: a.ages, audienceAge: topAge ? `${topAge} anos` : null } : {}),
    ...(a.topCity ? { audienceTopCity: a.topCity } : {}),
    audienceSource: source,
    audienceUpdatedAt: new Date(),
    ...(extra.proofUrls ? { audienceProofUrls: extra.proofUrls } : {}),
  }).where(eq(influencerProfiles.id, profileId));
}

/** Texto curto de origem, para o perfil público e o painel */
export function audienceSourceLabel(source: string | null | undefined, at: Date | null | undefined) {
  const when = at ? ` em ${at.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "";
  if (source === "INSTAGRAM") return `✓ Dados oficiais do Instagram, atualizados${when}.`;
  if (source === "PRINT") return `📷 Lido de prints do Instagram enviados pelo criador${when}.`;
  return "Informado pelo criador.";
}
