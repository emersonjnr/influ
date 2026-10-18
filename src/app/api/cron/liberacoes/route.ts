// Tarefa agendada (Vercel Cron, veja vercel.json): libera os pagamentos cujo prazo de revisão acabou,
// mesmo que ninguém abra o app. A Vercel envia "Authorization: Bearer <CRON_SECRET>".
import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/security";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { processAutoReleases } from "@/lib/deals";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  await processAutoReleases();
  // redes conectadas: atualiza seguidores uma vez por dia
  const { syncAllDue } = await import("@/lib/social-connect");
  await syncAllDue().catch(() => 0);
  // planos Pro: renova (saldo da carteira) quem vence nas próximas 24h; sem saldo, volta ao Grátis no vencimento
  const { renewDue } = await import("@/lib/subscription");
  const plans = await renewDue().catch(() => ({ renewed: 0, failed: 0 }));
  // hypes com mais de 30 dias já não contam para nada
  await db.execute(sql`delete from hypes where created_at < now() - interval '30 days'`);
  // faxina: erros com mais de 90 dias (prazo da Política de Privacidade) e links de senha vencidos
  await db.execute(sql`delete from error_log where created_at < now() - interval '90 days'`);
  await db.execute(sql`delete from password_resets where expires_at < now() - interval '1 day'`);
  return NextResponse.json({ ok: true, plans });
}
