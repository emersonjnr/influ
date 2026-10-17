// Cases de sucesso: parcerias concluídas que AS DUAS partes autorizaram mostrar.
// Não exibimos valores — só quem fez, o quê, onde e como foi avaliado.
import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, deals } from "@/db";
import type { Tier } from "@/db/schema";

export async function successCases(limit = 8, tiers?: Tier[]) {
  const rows = await db.query.deals.findMany({
    where: and(eq(deals.status, "CONCLUIDA"), eq(deals.showcaseBrand, true), eq(deals.showcaseInfluencer, true)),
    orderBy: desc(deals.completedAt), limit: limit * 3,
    with: { influencer: { with: { influencer: true } }, brand: { with: { brand: true } }, reviews: true },
  });
  return rows
    .filter((d) => !tiers || tiers.includes(d.influencer.influencer!.tier))
    .slice(0, limit)
    .map((d) => {
      const byBrand = d.reviews.find((r) => r.authorId === d.brandId);
      const byInf = d.reviews.find((r) => r.authorId === d.influencerId);
      return {
        id: d.id, title: d.title, platform: d.platform, completedAt: d.completedAt, deliveryUrl: d.deliveryUrl,
        tier: d.influencer.influencer!.tier as Tier,
        influencer: { id: d.influencerId, name: d.influencer.name, avatarUrl: d.influencer.avatarUrl, handle: d.influencer.influencer!.handle },
        brand: { id: d.brandId, name: d.brand.brand?.companyName ?? d.brand.name, avatarUrl: d.brand.avatarUrl },
        rating: byBrand?.rating ?? byInf?.rating ?? null,
        quote: byBrand?.comment || byInf?.comment || null,
        quoteBy: byBrand?.comment ? d.brand.brand?.companyName : d.influencer.name,
      };
    });
}
export type SuccessCase = Awaited<ReturnType<typeof successCases>>[number];
