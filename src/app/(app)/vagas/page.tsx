// CAMPANHAS COM VÁRIAS VAGAS — uma porta só para os dois jeitos de trabalhar com muitos criadores:
//  🎉 EVENTO EM GRUPO  (lib/collabs.ts): data marcada, até 20 criadores, chat do grupo, cada um com o próprio contrato.
//  📣 DIVULGAÇÃO EM ESCALA (lib/distributed.ts): dezenas a centenas de criadores, uma verba só, criadores do nível da marca para baixo.
// A marca escolhe pela INTENÇÃO; o criador vê tudo junto em "Vagas abertas".
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, collabs } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { listOpenCollabs } from "@/lib/collabs";
import { listMine, openForCreator } from "@/lib/distributed";
import { planLimits } from "@/lib/plans";
import { brl, dateBR } from "@/lib/constants";
import { PageTitle } from "@/components/ui";
import { CollabCard } from "@/components/collab-card";
import { DistCard } from "@/components/dist-card";

export const metadata = { title: "Campanhas com várias vagas" };
export const dynamic = "force-dynamic";

const VAGA_TYPES = {
  EVENTO: {
    icon: "🎉", name: "Evento ou ação em grupo", short: "Evento em grupo", href: "/collabs/nova",
    when: "Quando existe uma DATA e os criadores precisam se encontrar ou se combinar.",
    examples: ["Inauguração da loja com 5 criadores da cidade", "Noite de degustação no restaurante", "Lançamento presencial de coleção"],
    how: ["Até 20 criadores", "Chat do grupo para combinar horário e roteiro", "Cada criador negocia, assina e recebe o seu contrato", "Para criadores do seu nível e vizinhos"],
  },
  ESCALA: {
    icon: "📣", name: "Divulgação em escala", short: "Vaga paga", href: "/distribuidas/nova",
    when: "Quando você quer MUITA gente falando do produto na mesma semana, cada um no seu perfil.",
    examples: ["Lançamento de produto com 50 micro criadores", "App novo sendo testado por criadores de todo o Brasil", "Campanha de Dia das Mães com dezenas de mães criadoras"],
    how: ["De 3 a 500 criadores", "Uma verba só, dividida em vagas já pagas", "Um termo de adesão, sem negociar um por um", "Qualquer nível, inclusive os pequenos", "Plano Marca Pro"],
  },
} as const;

export default async function Vagas() {
  const me = await requireUser();
  if (me.role === "INFLUENCER") {
    const seed = !!me.influencer?.seed;
    const [dist, evts] = seed ? [[], []] : await Promise.all([openForCreator(me, 60), listOpenCollabs(userTier(me), 60, undefined, true)]);
    return (
      <div>
        <PageTitle title="Vagas abertas" sub="Campanhas com várias vagas para o seu perfil. 📣 Vaga paga: o dinheiro já está depositado, entrou e produziu. 🎉 Evento em grupo: uma ação com data, combinada com outros criadores." />
        {seed && <p className="panel mb-6 p-5 text-sm text-ink-soft" data-testid="vagas-seed">🌱 As vagas pagas abrem quando você sair do nível Semente. Enquanto isso, participe dos <Link href="/desafios" className="font-semibold text-plum underline">🏆 desafios das marcas</Link> e pegue um <Link href="/afiliados" className="font-semibold text-plum underline">🔗 cupom de afiliado</Link>.</p>}
        {!seed && !dist.length && !evts.length && <p className="panel p-8 text-center text-mute">Nenhuma vaga aberta para o seu perfil agora. Novas aparecem aqui e no seu Início.</p>}
        {dist.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-lg font-bold">📣 Vagas pagas <span className="font-normal text-mute">· divulgação em escala</span></h2>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">{dist.map((c) => <li key={c.id}><DistCard c={c} /></li>)}</ul>
          </section>
        )}
        {evts.length > 0 && (
          <section>
            <h2 className="mb-3 text-lg font-bold">🎉 Eventos em grupo <span className="font-normal text-mute">· ações com data marcada</span></h2>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{evts.map((c) => <li key={c.id}><CollabCard c={c} /></li>)}</ul>
          </section>
        )}
      </div>
    );
  }

  const isBrand = me.role === "BRAND";
  const [myEvents, myScale] = isBrand
    ? await Promise.all([db.select().from(collabs).where(eq(collabs.brandId, me.id)).orderBy(desc(collabs.createdAt)), listMine(me.id)])
    : [[], []];
  const pro = planLimits(me).distributed;
  return (
    <div className="flex flex-col gap-8">
      <PageTitle title="Campanha com várias vagas" sub="Quer trabalhar com vários criadores ao mesmo tempo? Escolha pela intenção:" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2" data-testid="vagas-choice">
        {(["EVENTO", "ESCALA"] as const).map((k) => {
          const t = VAGA_TYPES[k];
          const locked = k === "ESCALA" && !pro;
          return (
            <article key={k} className={`panel flex flex-col p-5 sm:p-6 ${k === "EVENTO" ? "border-t-4 border-t-pink" : "border-t-4 border-t-brand"}`}>
              <p className="text-4xl" aria-hidden>{t.icon}</p>
              <h2 className="display mt-2 text-xl font-bold">{t.name}</h2>
              <p className="mt-1 font-semibold text-ink-soft">{t.when}</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-mute">Exemplos</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">{t.examples.map((e) => <li key={e}>{e}</li>)}</ul>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-mute">Como funciona</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm">{t.how.map((h) => <li key={h}>✓ {h}</li>)}</ul>
              {isBrand && (
                <Link href={locked ? "/planos#marcas" : t.href} className={`btn mt-5 w-full ${locked ? "btn-pro" : k === "EVENTO" ? "btn-vivid" : ""}`}>
                  {locked ? "⭐ Disponível no Marca Pro" : k === "EVENTO" ? "Criar evento em grupo" : "Criar divulgação em escala"}
                </Link>
              )}
            </article>
          );
        })}
      </div>

      {(myEvents.length > 0 || myScale.length > 0 || me.role === "ADMIN") && (
        <section>
          <h2 className="mb-3 text-lg font-bold">{me.role === "ADMIN" ? "Todas" : "Minhas campanhas com várias vagas"}</h2>
          {me.role === "ADMIN" ? (
            <p className="flex flex-wrap gap-2"><Link href="/collabs" className="btn btn-ghost btn-sm">🎉 Eventos em grupo</Link><Link href="/distribuidas" className="btn btn-ghost btn-sm">📣 Divulgações em escala</Link></p>
          ) : (
            <ul className="panel divide-y divide-line">
              {myScale.map(({ dc, used, pending }) => (
                <li key={dc.id}><Link href={`/distribuidas/${dc.id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-brand-soft">
                  <span className="min-w-0"><span className="badge bg-brand-soft text-brand-deep">📣 Em escala</span> <b>{dc.title}</b></span>
                  <span className="text-sm text-mute">{used}/{dc.slots} vagas · {brl(dc.amountPerSlot)}{pending ? ` · ${pending} candidato(s)` : ""} · {dc.open ? "aberta" : "encerrada"}</span>
                </Link></li>
              ))}
              {myEvents.map((c) => (
                <li key={c.id}><Link href={`/collabs/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 p-3 hover:bg-brand-soft">
                  <span className="min-w-0"><span className="badge bg-pink-soft text-pink">🎉 Evento</span> <b>{c.title}</b></span>
                  <span className="text-sm text-mute">{c.slots} vagas · {brl(c.amountPerSlot)} · {c.open ? "aberto" : "fechado"} · {dateBR(c.createdAt)}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
