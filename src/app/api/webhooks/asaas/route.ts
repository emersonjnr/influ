// Avisos do Asaas (cobrança paga, vencida, estornada; saque concluído ou recusado).
// Configure no Asaas: Integrações → Webhooks → URL https://SEU-SITE/api/webhooks/asaas
// e o mesmo "Token de autenticação" da variável ASAAS_WEBHOOK_TOKEN.
import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/security";
import { handleWebhook } from "@/lib/payments";
import { logError } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || !safeEqual(req.headers.get("asaas-access-token"), token)) {
    // registra a tentativa (aparece em Admin → Pagamentos), para descobrir token diferente entre Asaas e Vercel
    await logError({ source: "server", path: "POST /api/webhooks/asaas",
      message: !token ? "Webhook Asaas recusado: ASAAS_WEBHOOK_TOKEN não está configurado na Vercel" : "Webhook Asaas recusado: token diferente do ASAAS_WEBHOOK_TOKEN" }).catch(() => undefined);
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

/** Abrir no navegador só confirma que o endereço existe (o Asaas usa POST) */
export async function GET() {
  return NextResponse.json({ ok: true, mensagem: "Endereço do webhook do Asaas funcionando. O Asaas envia os avisos por POST com o token no cabeçalho asaas-access-token.", tokenConfigurado: Boolean(process.env.ASAAS_WEBHOOK_TOKEN) });
}
