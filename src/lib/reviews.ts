// Resumo das avaliações recebidas: média geral e média de cada critério.
import "server-only";
import { desc, eq } from "drizzle-orm";
import { db, reviews } from "@/db";
import { REVIEW_CRITERIA } from "./constants";

export async function reviewSummary(targetId: string, targetRole: "INFLUENCER" | "BRAND") {
  const list = await db.query.reviews.findMany({
    where: eq(reviews.targetId, targetId), orderBy: desc(reviews.createdAt), limit: 50,
    with: { author: { with: { brand: true } } },
  });
  const criteria = REVIEW_CRITERIA[targetRole].map(({ key, label }) => {
    const vals = list.map((r) => r.criteria[key]).filter((v): v is number => typeof v === "number");
    return { key, label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  });
  return { list, criteria };
}
