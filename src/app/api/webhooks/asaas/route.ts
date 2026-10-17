// Avisos do Asaas (cobrança paga, vencida, estornada; saque concluído ou recusado).
// Configure no Asaas: Integrações → Webhooks → URL https://SEU-SITE/api/webhooks/asaas
// e o mesmo "Token de autenticação" da variável ASAAS_WEBHOOK_TOKEN.
import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/payments";
import { logError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || req.headers.get("asaas-access-token") !== token) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "corpo inválido" }, { status: 400 });
  try {
    const result = await handleWebhook(body);
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    // erro nosso: devolvemos 500 para o Asaas tentar de novo mais tarde
    await logError({ source: "server", message: `webhook Asaas: ${(e as Error).message}`, stack: (e as Error).stack, path: "POST /api/webhooks/asaas" });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
