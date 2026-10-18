// CATÁLOGO DE PRODUTOS DA MARCA
// A marca cadastra o produto uma vez (foto, nome, preço, link) e depois só escolhe:
//  - na campanha ("quais produtos entram?") → aparecem para o criador e no contrato;
//  - na permuta ("escolher do catálogo") → descrição e valor já vêm preenchidos.
// Opcional de propósito: a padaria que só quer "divulgar o café colonial" nem vê esse passo.
import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, brandProducts } from "@/db";
import { DealError } from "./deals";
import { planLimits } from "./plans";
import { brl } from "./constants";
import type { BrandProduct } from "@/db/schema";

export async function listProducts(brandId: string, onlyActive = false) {
  return db.select().from(brandProducts)
    .where(and(eq(brandProducts.brandId, brandId), onlyActive ? eq(brandProducts.active, true) : undefined))
    .orderBy(asc(brandProducts.name));
}

export async function productsByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.select().from(brandProducts).where(inArray(brandProducts.id, ids));
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean) as BrandProduct[];
}

/** Só aceita produtos que são da própria marca (e ativos) */
export async function ownProductIds(brandId: string, ids: string[]) {
  const clean = [...new Set(ids.filter(Boolean))].slice(0, 20);
  if (!clean.length) return [];
  const rows = await db.select({ id: brandProducts.id }).from(brandProducts)
    .where(and(eq(brandProducts.brandId, brandId), eq(brandProducts.active, true), inArray(brandProducts.id, clean)));
  const ok = new Set(rows.map((r) => r.id));
  return clean.filter((id) => ok.has(id));
}

export async function assertProductSlot(me: { role: string; plan: string; planUntil: Date | null }, brandId: string) {
  const max = planLimits(me).products;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(brandProducts).where(eq(brandProducts.brandId, brandId));
  if (n >= max) throw new DealError(`Seu plano guarda até ${max} produtos no catálogo. Apague algum ou assine o Pro.`);
}

/** Linha usada no briefing/contrato: "- Pão de fermentação natural (R$ 18,00)" */
export const productLine = (p: { name: string; price: number | null }) => `- ${p.name}${p.price ? ` (${brl(p.price)})` : ""}`;
