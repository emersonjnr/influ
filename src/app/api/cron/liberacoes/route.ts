// Tarefa agendada (Vercel Cron, veja vercel.json): libera os pagamentos cujo prazo de revisão acabou,
// mesmo que ninguém abra o app. A Vercel envia "Authorization: Bearer <CRON_SECRET>".
import { NextResponse } from "next/server";
import { processAutoReleases } from "@/lib/deals";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  await processAutoReleases();
  return NextResponse.json({ ok: true });
}
