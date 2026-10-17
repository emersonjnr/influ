// "Baixar meus dados" (LGPD, art. 18): devolve um arquivo JSON com tudo o que a Influ guarda sobre a pessoa logada.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { exportMyData } from "@/lib/account";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Faça login." }, { status: 401 });
  if (!(await rateLimit(`export:${me.id}`, 5, 600))) return NextResponse.json({ error: "Muitos pedidos. Tente em alguns minutos." }, { status: 429 });
  const data = await exportMyData(me.id);
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="influ-meus-dados-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
