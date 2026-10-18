import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db, campaigns, deals } from "@/db";
import { requireUser } from "@/lib/auth";
import { activeBoosts } from "@/lib/boosts";
import { brl, dateBR } from "@/lib/constants";
import { BoostTag, Empty, Platforms } from "@/components/ui";
import { toggleCampaignAction } from "@/app/actions";
import { ActionForm } from "@/components/forms";

export const metadata = { title: "Campanhas" };

export default async function Campanhas() {
  const me = await requireUser();
  if (!me.brand) redirect("/perfil");
  const list = await db.select({
    c: campaigns,
    interested: sql<number>`(select count(*)::int from ${deals} where ${deals.campaignId} = ${campaigns.id})`,
    closed: sql<number>`(select count(*)::int from ${deals} where ${deals.campaignId} = ${campaigns.id} and ${deals.status} = 'CONCLUIDA')`,
  }).from(campaigns).where(eq(campaigns.brandId, me.brand.id)).orderBy(desc(campaigns.createdAt));
  const boosted = await activeBoosts("CAMPANHA");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-mute">O que sua marca precisa divulgar. Influenciadores do seu nível e dos vizinhos veem e se candidatam.</p>
        <span className="flex flex-wrap gap-2">
          <Link href="/distribuidas" className="btn btn-ghost">🧩 Distribuídas</Link>
          <Link href="/campanhas/nova" className="btn">Nova campanha</Link>
        </span>
      </div>
      {!list.length && <Empty title="Nenhuma campanha ainda" text="Descreva a ideia em uma frase e a IA monta o briefing." href="/campanhas/nova" cta="Criar a primeira" />}
      <ul className="flex flex-col gap-3">
        {list.map(({ c, interested, closed }) => (
          <li key={c.id} className={`panel p-4 ${c.open ? "" : "opacity-70"}`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {boosted.has(c.id) && <BoostTag />}
                  {c.open && c.publishAt && c.publishAt > new Date()
                    ? <span className="rounded-full bg-violet/10 px-2 py-0.5 text-xs font-bold text-violet">🗓️ Agendada para {dateBR(c.publishAt, true)}</span>
                    : <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${c.open ? "bg-jade-soft text-jade" : "bg-bg text-mute"}`}>{c.open ? "Aberta" : "Encerrada"}</span>}
                </div>
                <Link href={`/campanhas/${c.id}`} className="display mt-1 block text-lg font-bold hover:text-plum">{c.title}</Link>
                <p className="text-sm text-mute"><Platforms list={c.platforms} /> · criada em {dateBR(c.createdAt)} · {c.city ? `${c.city}/${c.state}` : "todo o Brasil"}</p>
              </div>
              <b className="display text-lg text-jade">{brl(c.budget)}</b>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
              <span className="mr-auto text-ink-soft"><b>{interested}</b> interessados · <b>{closed}</b> concluídas</span>
              <Link href={`/campanhas/${c.id}`} className="btn btn-ghost btn-sm">Ver interessados</Link>
              {c.open && !(c.publishAt && c.publishAt > new Date()) && <Link href={`/destaque?campanha=${c.id}`} className="btn btn-ghost btn-sm">Destacar</Link>}
              <ActionForm action={toggleCampaignAction} hidden={{ id: c.id }}>
                <button className="btn btn-ghost btn-sm">{c.open ? "Encerrar" : "Reabrir"}</button>
              </ActionForm>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
