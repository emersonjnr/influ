// Carrega os dados de demonstração na nuvem, sem precisar de terminal.
// Uso (no navegador):  https://SEU-SITE/api/admin/seed?token=SEU_SEED_TOKEN
//   - por padrão só popula se o banco estiver VAZIO (seguro);
//   - &reset=1 apaga tudo e recria a demo (use só no ambiente de demonstração!).
//   - &ilustrar=1 só coloca imagens ilustrativas nos perfis da demo sem foto (não apaga nada).
// Sem a variável SEED_TOKEN configurada, a rota fica desligada.
import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/security";
import { seedDemo, illustrateDemo } from "@/db/seed";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // o seed faz centenas de inserções; damos até 60 s

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = process.env.SEED_TOKEN;
  if (!token || token.length < 16 || !safeEqual(url.searchParams.get("token"), token)) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  // &ilustrar=1 só coloca as imagens ilustrativas nos perfis da demo que estão sem foto (não apaga nada)
  if (url.searchParams.get("ilustrar") === "1") {
    const n = await illustrateDemo();
    return NextResponse.json({ ok: true, message: `${n} perfis da demonstração ganharam imagens ilustrativas.` });
  }
  const reset = url.searchParams.get("reset") === "1";
  if (reset && process.env.ASAAS_ENV === "production") {
    return NextResponse.json({ error: "reset bloqueado: pagamentos reais (ASAAS_ENV=production) estão ligados" }, { status: 400 });
  }
  if (reset && process.env.DEMO_MODE !== "1") {
    return NextResponse.json({ error: "reset só é permitido com DEMO_MODE=1 (para não apagar dados reais)" }, { status: 400 });
  }
  const r = await seedDemo({ ifEmpty: !reset });
  return NextResponse.json(r);
}
