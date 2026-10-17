// "Mecanismo de validação de saque" do Asaas: antes de qualquer transferência sair da conta,
// o Asaas pergunta aqui se pode. Só aprovamos saques que a própria Influ registrou.
// Configure no Asaas: Integrações → Mecanismos de segurança → URL https://SEU-SITE/api/webhooks/asaas/saque
import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/security";
import { approveOutgoing } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || !safeEqual(req.headers.get("asaas-access-token"), token)) {
    return NextResponse.json({ status: "REFUSED", refuseReason: "Token inválido." }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await approveOutgoing(body));
}
