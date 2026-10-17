// O navegador avisa aqui quando uma tela quebra (error.tsx / global-error.tsx).
import { NextResponse } from "next/server";
import { gt, sql } from "drizzle-orm";
import { db, errorLog } from "@/db";
import { getSession } from "@/lib/auth";
import { logError } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/security";

export async function POST(req: Request) {
  if (!(await rateLimit(`erros:ip:${await clientIp()}`, 30, 60))) return NextResponse.json({ ok: false }, { status: 429 });
  // freio contra enxurrada (um bug em loop não pode encher o banco)
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(errorLog).where(gt(errorLog.createdAt, sql`now() - interval '1 hour'`));
  if (r.n > 500) return NextResponse.json({ ok: false }, { status: 429 });
  const b = await req.json().catch(() => ({})) as Record<string, unknown>;
  const s = await getSession();
  await logError({ source: "client", message: String(b.message ?? "Erro no navegador"), stack: b.stack ? String(b.stack) : null,
    digest: b.digest ? String(b.digest) : null, path: b.path ? String(b.path) : null, userId: s?.userId ?? null });
  return NextResponse.json({ ok: true });
}
