// CAMPANHAS DISTRIBUÍDAS: a marca vê as dela; o criador vê as vagas abertas para o nível dele.
import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, distributedCampaigns } from "@/db";
import { requireUser } from "@/lib/auth";
import { listMine, openForCreator, tierLabels } from "@/lib/distributed";
import { planLimits } from "@/lib/plans";
import { brl, dateBR } from "@/lib/constants";
import { Empty, PageTitle } from "@/components/ui";
import { DistCard } from "@/components/dist-card";

export const metadata = { title: "Campanhas distribuídas" };

export default async function Distribuidas() {
  const me = await requireUser();
  if (me.role === "INFLUENCER") {
    const list = await openForCreator(me, 60);
    return (
      <div>
        <PageTitle title="Vagas pagas de campanhas distribuídas" sub="Marcas (inclusive grandes) dividem a verba entre muitos criadores. O pagamento já está depositado: entrou, assinou, produziu e recebeu." />
        {list.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">{list.map((c) => <li key={c.id}><DistCard c={c} /></li>)}</ul>
        ) : <Empty title="Nenhuma vaga aberta para o seu perfil agora" text="Novas campanhas distribuídas aparecem aqui e no seu Início." />}
      </div>
    );
  }
  const rows = me.role === "ADMIN"
    ? (await db.select().from(distributedCampaigns).orderBy(desc(distributedCampaigns.createdAt)).limit(100)).map((dc) => ({ dc, used: 0, done: 0, pending: 0 }))
    : await listMine(me.id);
  return (
    <div>
      <PageTitle title="Campanhas distribuídas" sub="Uma verba para muitos criadores: um termo, um depósito e um painel para acompanhar tudo."
        action={me.role === "BRAND" ? <Link href="/distribuidas/nova" className={`btn ${planLimits(me).distributed ? "" : "btn-pro"}`}>{planLimits(me).distributed ? "Nova campanha distribuída" : "⭐ Nova (Pro)"}</Link> : undefined} />
      {!rows.length ? <Empty title="Nenhuma campanha distribuída ainda" text="Ideal para lançamentos: dezenas de criadores falando do seu produto na mesma semana." href="/distribuidas/nova" cta="Criar a primeira" /> : (
        <ul className="flex flex-col gap-3">
          {rows.map(({ dc, used, done, pending }) => (
            <li key={dc.id} className={`panel p-4 ${dc.open ? "" : "opacity-70"}`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${dc.open ? "bg-jade-soft text-jade" : "bg-bg text-mute"}`}>{dc.open ? "Aberta" : "Encerrada"}</span>
                  <Link href={`/distribuidas/${dc.id}`} className="display mt-1 block text-lg font-bold hover:text-plum">{dc.title}</Link>
                  <p className="text-sm text-mute">{brl(dc.amountPerSlot)} por criador · níveis {tierLabels(dc.targetTiers)} · criada em {dateBR(dc.createdAt)}</p>
                </div>
                <b className="display text-lg text-jade">{brl(dc.funded)}</b>
              </div>
              {me.role === "BRAND" && <p className="mt-2 border-t border-line pt-2 text-sm text-ink-soft"><b>{used}</b> de {dc.slots} vagas · <b>{done}</b> concluídas{pending ? <> · <b className="text-alert">{pending} candidato(s) esperando</b></> : null}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
