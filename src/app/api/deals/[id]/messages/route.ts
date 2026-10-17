// API do chat da parceria.
// GET  ?after=<data ISO>  → mensagens novas (o front consulta a cada 2,5s)
// POST { content }        → envia mensagem (passa pela moderação de IA)
import { NextResponse } from "next/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { db, messages, deals } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { DealError, sendMessage } from "@/lib/deals";
import { managesInfluencer, actAs, tellInfluencer, type Actor } from "@/lib/agency";
import { rateLimit } from "@/lib/security";

async function access(id: string) {
  const me = await getCurrentUser();
  if (!me) return null;
  const d = await db.query.deals.findFirst({ where: eq(deals.id, id) });
  if (!d) return null;
  if (me.role === "AGENCY") return (await managesInfluencer(me.id, d.influencerId)) ? { me, d } : null; // só leitura (POST bloqueado abaixo)
  if (me.role !== "ADMIN" && d.brandId !== me.id && d.influencerId !== me.id) return null;
  return { me, d };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await access(id);
  if (!a) return NextResponse.json({ error: "sem acesso" }, { status: 403 });
  const afterRaw = new URL(req.url).searchParams.get("after");
  const after = afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? afterRaw : null;
  const rows = await db.query.messages.findMany({
    where: after ? and(eq(messages.dealId, id), gt(messages.createdAt, new Date(after))) : eq(messages.dealId, id),
    orderBy: asc(messages.createdAt),
    with: { sender: { columns: { id: true, name: true } } },
  });
  // o texto original de mensagens com contato oculto só é visível para a moderação
  const safe = rows.map(({ hiddenContent, ...m }) => (a.me.role === "ADMIN" ? { ...m, hiddenContent } : m));
  // estado atual dos cartões de proposta (para atualizar "Aceitar/Rejeitar" dos dois lados)
  const proposals = Object.fromEntries((await db.select({ id: messages.id, meta: messages.meta }).from(messages)
    .where(and(eq(messages.dealId, id), eq(messages.kind, "PROPOSAL")))).map((m) => [m.id, m.meta]));
  return NextResponse.json({ messages: safe, status: a.d.status, updatedAt: a.d.updatedAt, proposals });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await access(id);
  if (!a) return NextResponse.json({ error: "sem acesso" }, { status: 403 });
  if (a.me.role === "ADMIN" && a.d.brandId !== a.me.id) {
    return NextResponse.json({ error: "Administradores apenas acompanham o chat." }, { status: 400 });
  }
  try {
    // agência só escreve se o influenciador liberou "negociar por mim"
    let actor: Actor = a.me;
    if (a.me.role === "AGENCY") {
      try { actor = await actAs(a.me, a.d.influencerId, "negotiate"); }
      catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 403 }); }
    }
    if (!(await rateLimit(`chat:${a.me.id}`, 30, 60))) return NextResponse.json({ error: "Calma! Muitas mensagens em pouco tempo." }, { status: 429 });
    const { content } = await req.json();
    const { hiddenContent: _hidden, ...msg } = await sendMessage(id, actor, String(content ?? ""));
    if (actor.actorId) await tellInfluencer(actor, a.d, "escreveu na negociação");
    // devolve com o nome de quem escreveu, para a bolha já aparecer identificada
    return NextResponse.json({ message: { ...msg, sender: { name: a.me.role === "AGENCY" ? `${a.me.name} · ${a.me.agency?.agencyName ?? "agência"}` : a.me.name } } });
    return NextResponse.json({ message: msg });
  } catch (e) {
    const m = e instanceof DealError ? e.message : "Falha ao enviar.";
    return NextResponse.json({ error: m }, { status: 400 });
  }
}
