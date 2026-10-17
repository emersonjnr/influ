// Clique numa notificação: marca como lida e leva para a tela certa.
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, notifications } from "@/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getCurrentUser();
  if (!me) return NextResponse.redirect(new URL("/login", req.url));
  const [n] = await db.update(notifications).set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, me.id))).returning({ link: notifications.link });
  // só aceitamos links internos (começando com "/"), para ninguém usar isso como redirecionador
  const dest = n?.link && /^\/(?![\/\\])/.test(n.link) && !n.link.includes("\\") ? n.link : "/notificacoes";
  return NextResponse.redirect(new URL(dest, req.url));
}
