// 🏆 Desafios abertos: a vitrine (criadores) e "meus desafios" (marca)
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { brandChallenges, listOpenChallenges, myEntries, CHALLENGE_LIMITS } from "@/lib/challenges";
import { PageTitle } from "@/components/ui";
import { ChallengeCard, endsText } from "@/components/seed";
import { dateBR } from "@/lib/constants";

export const metadata = { title: "Desafios das marcas" };

const ENTRY: Record<string, string> = { ENVIADO: "Enviado", DESTAQUE: "🏆 Destaque", RECUSADO: "Não selecionado" };

export default async function Desafios() {
  const me = await requireUser();
  const [open, mine, entries] = await Promise.all([
    listOpenChallenges(60), me.brand ? brandChallenges(me.id) : Promise.resolve([]), me.influencer ? myEntries(me.id) : Promise.resolve([]),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="🏆 Desafios das marcas"
        sub={me.brand ? "Lance um desafio: criadores de todos os tamanhos postam sobre a sua marca, sem contrato e sem custo. Você escolhe os destaques e, se quiser, dá um prêmio."
          : `Poste o que o desafio pede, envie o link e concorra aos destaques. Vale para todo mundo, inclusive quem está começando. Até ${CHALLENGE_LIMITS.entriesPerWeek} participações por semana.`}
        action={me.brand ? <Link href="/desafios/novo" className="btn btn-vivid">+ Novo desafio</Link> : undefined} />

      {me.brand && (
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Meus desafios</h2>
          {!mine.length && <p className="mt-1 text-sm text-mute">Você ainda não lançou nenhum desafio.</p>}
          <ul className="mt-3 flex flex-col gap-2">
            {mine.map(({ c, entries: n }) => (
              <li key={c.id}><Link href={`/desafios/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg p-3 hover:ring-2 hover:ring-brand">
                <span className="min-w-0"><b className="block truncate">{c.title}</b><span className="text-xs text-mute">{c.open ? endsText(c.endsAt) : "encerrado"} · {n} participação(ões)</span></span>
                <span className="btn btn-ghost btn-sm">Ver participações</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      {entries.length > 0 && (
        <section className="panel p-5" data-testid="my-entries">
          <h2 className="display text-lg font-bold">Minhas participações</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {entries.map((r) => (
              <li key={r.e.id}><Link href={`/desafios/${r.e.challengeId}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg p-3 hover:ring-2 hover:ring-brand">
                <span className="min-w-0"><b className="block truncate">{r.title}</b><span className="text-xs text-mute">{r.company} · enviado em {dateBR(r.e.createdAt)}</span></span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.e.status === "DESTAQUE" ? "bg-ouro-soft text-ouro" : "bg-white text-ink-soft ring-1 ring-line"}`}>{ENTRY[r.e.status]}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="display mb-3 text-lg font-bold">No ar agora</h2>
        {!open.length && <p className="panel p-5 text-sm text-mute">Nenhum desafio no ar agora. Volte em breve!</p>}
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {open.map((r) => <ChallengeCard key={r.c.id} c={{ ...r.c, company: r.company, brandAvatar: r.brandAvatar, entries: r.entries }} />)}
        </div>
      </section>
    </div>
  );
}
