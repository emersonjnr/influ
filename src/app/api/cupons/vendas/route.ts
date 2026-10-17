// API para a LOJA ONLINE da marca registrar vendas com cupom automaticamente.
//
//   POST /api/cupons/vendas
//   Authorization: Bearer <chave da marca>   (Meu painel → Integração)
//   { "cupom": "LARI10", "valor": 129.90, "pedido": "#1042" }
//
// Responde 201 com o cupom reconhecido. Erros: 401 (chave), 404 (cupom), 400 (valor).
import { NextResponse } from "next/server";
import { registerUseByApi } from "@/lib/coupons";
import { DealError } from "@/lib/deals";
import { clientIp, rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!key) return NextResponse.json({ erro: "Envie a chave no cabeçalho Authorization: Bearer <chave>." }, { status: 401 });
  if (!(await rateLimit(`cupons:${key.slice(0, 40)}`, 120, 60)) || !(await rateLimit(`cupons:ip:${await clientIp()}`, 300, 60)))
    return NextResponse.json({ erro: "Muitas requisições. Tente de novo em um minuto." }, { status: 429 });
  let body: { cupom?: string; valor?: number | string; pedido?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ erro: "JSON inválido." }, { status: 400 }); }
  const valor = Number(String(body.valor ?? "").replace(",", "."));
  if (!body.cupom || !Number.isFinite(valor)) return NextResponse.json({ erro: "Informe cupom e valor (em reais)." }, { status: 400 });
  try {
    const code = await registerUseByApi(key, body.cupom, Math.round(valor * 100), body.pedido ? String(body.pedido).slice(0, 40) : null);
    return NextResponse.json({ ok: true, cupom: code }, { status: 201 });
  } catch (e) {
    const msg = e instanceof DealError ? e.message : "Falha ao registrar.";
    return NextResponse.json({ erro: msg }, { status: msg.includes("Chave") ? 401 : msg.includes("não encontrado") ? 404 : 400 });
  }
}
