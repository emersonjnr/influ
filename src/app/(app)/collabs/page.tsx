import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, collabs } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { listOpenCollabs } from "@/lib/collabs";
import { PageTitle } from "@/components/ui";
import { CollabCard } from "@/components/collab-card";
import { brl, dateBR } from "@/lib/constants";

export const metadata = { title: "Eventos em grupo" };
export const dynamic = "force-dynamic";

export default async function Collabs() {
  const me = await requireUser();
  const open = await listOpenCollabs(me.role === "ADMIN" ? null : userTier(me), 48, undefined, me.role === "INFLUENCER");
  const mine = me.role === "BRAND" ? await db.select().from(collabs).where(eq(collabs.brandId, me.id)).orderBy(desc(collabs.createdAt)) : [];
  return (
    <div>
      <PageTitle title="🎉 Eventos em grupo" sub="Ações com data marcada e vários criadores juntos (inauguração, degustação, lançamento presencial). Cada um tem o próprio contrato e pagamento protegido; o grupo combina tudo num chat."
        action={me.role === "BRAND" && <span className="flex flex-wrap gap-2"><Link href="/vagas" className="btn btn-ghost">Ver os dois tipos</Link><Link href="/collabs/nova" className="btn btn-vivid">Criar evento em grupo</Link></span>} />
      {mine.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Meus eventos em grupo</h2>
          <ul className="panel divide-y divide-line">
            {mine.map((c) => (
              <li key={c.id}><Link href={`/collabs/${c.id}`} className="flex flex-wrap justify-between gap-2 p-3 hover:bg-brand-soft">
                <span className="font-semibold">{c.title}</span><span className="text-sm text-mute">{c.slots} vagas · {brl(c.amountPerSlot)} · {c.open ? "aberta" : "fechada"} · {dateBR(c.createdAt)}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
      {open.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{open.map((c) => <li key={c.id}><CollabCard c={c} /></li>)}</ul>
      ) : <p className="panel p-8 text-center text-mute">Nenhum evento em grupo aberto no seu nível agora.</p>}
    </div>
  );
}
