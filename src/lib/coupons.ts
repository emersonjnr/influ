// ============================================================
// Cupom rastreável: cada influenciador divulga o SEU cupom (ex.: LARI10).
// Cada venda com o cupom é registrada → a marca vê quanto a publi vendeu de verdade.
//
// Duas formas de registrar a venda:
//  1. Manual: no balcão, a marca digita "venda com LARI10, R$ 48" no app.
//  2. Automática: a loja online chama nossa API com a chave da marca
//     (POST /api/cupons/vendas) — ver Meu painel → Integração.
// ============================================================
import "server-only";
import { randomBytes } from "crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, coupons, couponUses, deals, brandProfiles } from "@/db";
import { DealError } from "./deals";
import { cleanText } from "./moderation";
import { notify } from "./notify";
import { brl } from "./constants";
import type { CurrentUser } from "./auth";

export function normalizeCode(c: string) {
  return c.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 15);
}
export function suggestCode(influencerName: string) {
  return normalizeCode(influencerName.split(" ")[0]) + "10";
}

export async function createCoupon(me: CurrentUser, dealId: string, codeRaw: string, benefitRaw: string) {
  const [d] = await db.select().from(deals).where(eq(deals.id, dealId));
  if (!d || d.brandId !== me.id) throw new DealError("Apenas a marca da parceria cria o cupom.");
  if (["NEGOCIACAO", "CANCELADA"].includes(d.status)) throw new DealError("Crie o cupom depois que o contrato for gerado.");
  const code = normalizeCode(codeRaw);
  const benefit = cleanText(benefitRaw.trim()).slice(0, 80);
  if (code.length < 3) throw new DealError("O cupom precisa ter pelo menos 3 letras ou números (ex.: LARI10).");
  if (benefit.length < 3) throw new DealError("Diga o benefício do cupom (ex.: 10% de desconto).");
  const [existing] = await db.select().from(coupons).where(and(eq(coupons.brandId, me.id), eq(coupons.code, code)));
  if (existing && existing.influencerId !== d.influencerId) throw new DealError("Esse código já é de outro influenciador da sua marca.");
  if (existing) { // mesmo influenciador: reaproveita (ex.: parceria mensal) e liga a esta parceria
    await db.update(coupons).set({ dealId: d.id, benefit, active: true }).where(eq(coupons.id, existing.id));
    return existing;
  }
  const [c] = await db.insert(coupons).values({ brandId: me.id, influencerId: d.influencerId, dealId: d.id, code, benefit }).returning();
  await notify({ userId: d.influencerId, kind: "CONTRATO", dealId: d.id, link: `/parcerias/${d.id}`, title: `Seu cupom: ${code}`, body: `${benefit}. Divulgue na publi: cada venda conta no seu perfil.` });
  return c;
}

async function recordUse(couponId: string, amount: number, source: "MANUAL" | "API", note: string | null) {
  if (!Number.isFinite(amount) || amount < 100 || amount > 100_000_000) throw new DealError("Valor da venda inválido (mínimo R$ 1).");
  const [c] = await db.select().from(coupons).where(eq(coupons.id, couponId));
  if (!c || !c.active) throw new DealError("Cupom inativo.");
  // cupom de afiliado: a venda já gera a comissão do criador (paga depois pela marca)
  const commission = c.affiliateProgramId ? await (await import("./affiliates")).commissionFor(couponId, Math.round(amount)) : 0;
  await db.insert(couponUses).values({ couponId, amount: Math.round(amount), source, note: note ? cleanText(note).slice(0, 120) : null, commission });
  await notify({ userId: c.influencerId, kind: "RECEBIDO", link: c.dealId ? `/parcerias/${c.dealId}` : c.affiliateProgramId ? "/afiliados" : "/painel", group: true,
    title: `Seu cupom ${c.code} gerou vendas 🛍️`, body: `Última: ${brl(Math.round(amount))}${commission ? ` · sua comissão: ${brl(commission)}` : ""}` });
}

export async function registerUseManual(me: CurrentUser, couponId: string, amount: number, note: string) {
  const [c] = await db.select().from(coupons).where(eq(coupons.id, couponId));
  if (!c || c.brandId !== me.id) throw new DealError("Cupom não encontrado.");
  await recordUse(couponId, amount, "MANUAL", note);
}

/** API da loja online: a chave identifica a marca; o código identifica o influenciador */
export async function registerUseByApi(apiKey: string, codeRaw: string, amount: number, orderRef: string | null) {
  const [b] = await db.select({ userId: brandProfiles.userId }).from(brandProfiles).where(eq(brandProfiles.apiKey, apiKey));
  if (!b) throw new DealError("Chave inválida.");
  const [c] = await db.select().from(coupons).where(and(eq(coupons.brandId, b.userId), eq(coupons.code, normalizeCode(codeRaw))));
  if (!c) throw new DealError("Cupom não encontrado para esta marca.");
  await recordUse(c.id, amount, "API", orderRef ? `Pedido ${orderRef}` : null);
  return c.code;
}

export async function rotateApiKey(me: CurrentUser) {
  if (!me.brand) throw new DealError("Apenas marcas.");
  const key = "influ_" + randomBytes(24).toString("base64url");
  await db.update(brandProfiles).set({ apiKey: key }).where(eq(brandProfiles.id, me.brand.id));
  return key;
}

/** Cupom da parceria + números */
export async function dealCoupon(dealId: string) {
  const [c] = await db.select().from(coupons).where(eq(coupons.dealId, dealId));
  if (!c) return null;
  const [s] = await db.select({ uses: sql<number>`count(*)::int`, revenue: sql<number>`coalesce(sum(${couponUses.amount}),0)::int` }).from(couponUses).where(eq(couponUses.couponId, c.id));
  const recent = await db.select().from(couponUses).where(eq(couponUses.couponId, c.id)).orderBy(desc(couponUses.createdAt)).limit(5);
  return { ...c, uses: s.uses, revenue: s.revenue, recent };
}

/** Total vendido pelos cupons de um influenciador (prova social no perfil) */
export async function influencerSales(influencerId: string) {
  const [s] = await db.select({ uses: sql<number>`count(${couponUses.id})::int`, revenue: sql<number>`coalesce(sum(${couponUses.amount}),0)::int`, brands: sql<number>`count(distinct ${coupons.brandId})::int` })
    .from(coupons).leftJoin(couponUses, eq(couponUses.couponId, coupons.id)).where(eq(coupons.influencerId, influencerId));
  return s;
}
export async function salesByInfluencers(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await db.select({ id: coupons.influencerId, revenue: sql<number>`coalesce(sum(${couponUses.amount}),0)::int` })
    .from(coupons).leftJoin(couponUses, eq(couponUses.couponId, coupons.id)).where(inArray(coupons.influencerId, ids)).groupBy(coupons.influencerId);
  return new Map(rows.map((r) => [r.id, r.revenue]));
}
