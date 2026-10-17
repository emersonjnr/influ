// O sino consulta esta rota de tempos em tempos para atualizar o contador sem recarregar a página.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listNotifications, unreadCount, markRead } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  const [unread, items] = await Promise.all([unreadCount(me.id), listNotifications(me.id, 8)]);
  return NextResponse.json({ unread, items: items.map(({ userId: _u, ...n }) => n) });
}

/** "Marcar todas como lidas" */
export async function POST() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "não autenticado" }, { status: 401 });
  await markRead(me.id);
  return NextResponse.json({ ok: true });
}
