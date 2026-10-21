// ============================================================
// 🌱 SEMENTE: o criador que ainda não tem 3.000 numa rede principal (MIN_MAIN_NETWORK).
// - Participa: feed, curtidas, hype, desafios abertos, cupom de afiliado, indicação.
// - Ainda não: parceria paga, vitrine de serviços, busca das marcas, destaque pago.
// - Promoção automática: quando uma rede principal passa de 3.000, vira criador "de verdade".
// ============================================================
import "server-only";
import { eq } from "drizzle-orm";
import { db, influencerProfiles, socialAccounts } from "@/db";
import { DealError } from "./deals";
import { MIN_MAIN_NETWORK, MIN_MAIN_TEXT, PLATFORM_LABEL, audienceWord, isSeedBy, mainNetwork } from "./constants";

/** Recalcula o status de Semente pelas redes da pessoa (e avisa quando ela é promovida) */
export async function refreshSeed(userId: string) {
  const p = await db.query.influencerProfiles.findFirst({ where: eq(influencerProfiles.userId, userId) });
  if (!p) return null;
  const all = await db.select({ platform: socialAccounts.platform, followers: socialAccounts.followers, verified: socialAccounts.verified, proof: socialAccounts.proofStatus })
    .from(socialAccounts).where(eq(socialAccounts.userId, userId));
  // REQUIRE_VERIFIED_MAIN=1: só vale a rede conectada (✓) ou conferida por print. Ligue quando as conexões estiverem abertas.
  const nets = process.env.REQUIRE_VERIFIED_MAIN === "1" ? all.filter((n) => n.verified || n.proof === "APROVADO") : all;
  const seed = isSeedBy(nets);
  if (seed !== p.seed) {
    await db.update(influencerProfiles).set({ seed }).where(eq(influencerProfiles.id, p.id));
    if (!seed) {
      const { notify } = await import("./notify");
      const m = mainNetwork(nets)!;
      await notify({ userId, kind: "CONTA", link: "/painel", title: "🎉 Você saiu do nível Semente!",
        body: `${PLATFORM_LABEL[m.platform]} passou de ${MIN_MAIN_NETWORK.toLocaleString("pt-BR")} ${audienceWord(m.platform)}. Agora as marcas te encontram e você já pode fechar parcerias pagas.` });
    }
  }
  return seed;
}

/** Progresso até sair do Semente: maior rede principal e quanto falta */
export function seedProgress(nets: { platform: string; followers: number }[]) {
  const m = mainNetwork(nets);
  const have = m?.followers ?? 0;
  return { platform: m?.platform ?? null, have, need: Math.max(0, MIN_MAIN_NETWORK - have), pct: Math.min(100, Math.round((have / MIN_MAIN_NETWORK) * 100)) };
}

export const SEED_BLOCK = () => `Você está no nível Semente 🌱: as parcerias pagas abrem quando você tiver ${MIN_MAIN_TEXT()}. Enquanto isso, participe dos desafios abertos e divulgue cupons de afiliado.`;

/** Barra de proteção: criador Semente ainda não fecha parceria paga */
export function assertNotSeed(p: { seed: boolean } | null | undefined, self: boolean) {
  if (p?.seed) throw new DealError(self ? SEED_BLOCK() : "Este criador ainda está no nível Semente 🌱 e não fecha parcerias pagas.");
}
