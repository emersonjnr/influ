// Verificação de saúde: a Vercel (ou um monitor como UptimeRobot) chama para saber se o app e o banco estão de pé.
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({ ok: true, banco: "ok", hora: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false, banco: "fora do ar" }, { status: 503 });
  }
}
