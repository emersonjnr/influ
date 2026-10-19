// Curadoria da lista de espera: conferir, aprovar em lote, ativar as contas no lançamento e, depois, encerrar a lista.
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { adminList, stats, socialUrl, launchDate, waitlistOpen } from "@/lib/waitlist";
import { MIN_FOLLOWERS, PLATFORM_LABEL, brl, compact, dateBR } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PageTitle } from "@/components/ui";
import { waitlistActivateAction, waitlistNoteAction, waitlistPurgeAction, waitlistReviewAction } from "@/app/actions";

export const metadata = { title: "Lista de espera" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { PENDENTE: "bg-bg text-ink-soft ring-1 ring-line", APROVADO: "bg-jade-soft text-jade", RECUSADO: "bg-danger-soft text-danger", ATIVADO: "bg-violet-soft text-violet" };

export default async function AdminLista({ searchParams }: { searchParams: Promise<{ tipo?: string; status?: string; q?: string; so?: string }> }) {
  await requireUser("ADMIN");
  const sp = await searchParams;
  const [rows, st] = await Promise.all([adminList({ kind: sp.tipo, status: sp.status, q: sp.q, only: sp.so }), stats()]);
  const launch = launchDate();
  const ready = rows.filter((r) => r.status === "APROVADO" && r.confirmedAt && !r.userId).length;

  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Lista de espera" sub={`Pré-cadastros do lançamento. Criadores precisam de ${MIN_FOLLOWERS.toLocaleString("pt-BR")} seguidores (somando as redes); quem está abaixo fica guardado, mas não é ativado.`}
        action={<a href="/api/admin/lista" className="btn btn-ghost" data-testid="csv">⬇ Baixar CSV</a>} />

      <p className={`rounded-xl p-3 text-sm ${waitlistOpen() ? "bg-jade-soft text-jade" : "bg-bg text-ink-soft"}`}>
        {waitlistOpen() ? "🟢 Modo pré-lançamento LIGADO: a home leva para a lista de espera e o cadastro direto está fechado." : "Modo pré-lançamento desligado (WAITLIST_MODE ≠ 1): o cadastro normal está aberto."}
        {launch && <> Lançamento: <b>{dateBR(launch)}</b>.</>}
      </p>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="wl-kpis">
        {[["Pré-cadastros", st.total], ["E-mail confirmado", st.confirmed], ["Criadores", st.creators], ["Marcas", st.brands],
          ["Abaixo do mínimo", st.below], ["Aprovados", st.approved], ["Contas ativadas", st.activated], ["Vieram por indicação", st.referred]].map(([l, v]) => (
          <div key={l} className="panel min-w-0 p-3"><p className="truncate text-xs font-semibold text-mute">{l}</p><p className="display text-2xl font-extrabold">{v}</p></div>
        ))}
      </section>
      {(st.cities.length > 0 || st.niches.length > 0) && (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="panel p-4"><p className="mb-2 text-sm font-bold">Cidades</p>{st.cities.map((c) => <p key={c.city} className="flex justify-between text-sm"><span>{c.city}</span><b>{c.n}</b></p>)}</div>
          <div className="panel p-4"><p className="mb-2 text-sm font-bold">Nichos e segmentos</p>{st.niches.map((c) => <p key={c.niche} className="flex justify-between text-sm"><span>{c.niche}</span><b>{c.count}</b></p>)}</div>
        </section>
      )}

      {/* filtros (GET) */}
      <form className="panel grid grid-cols-2 gap-2 p-3 sm:grid-cols-[1fr_9rem_9rem_11rem_auto]">
        <input name="q" defaultValue={sp.q} placeholder="Buscar nome, e-mail, cidade, @…" className="input col-span-2 sm:col-span-1" />
        <select name="tipo" defaultValue={sp.tipo ?? ""} className="input"><option value="">Todos</option><option value="INFLUENCER">Criadores</option><option value="BRAND">Marcas</option></select>
        <select name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Qualquer status</option>{Object.keys(STATUS).map((s) => <option key={s}>{s}</option>)}</select>
        <select name="so" defaultValue={sp.so ?? ""} className="input col-span-2 sm:col-span-1"><option value="">Sem filtro extra</option><option value="recomendados">⭐ Recomendados</option><option value="confirmados">E-mail confirmado</option><option value="nao-confirmados">Não confirmados</option><option value="abaixo">Abaixo do mínimo</option></select>
        <button className="btn col-span-2 sm:col-span-1">Filtrar</button>
      </form>

      {/* ações em lote: os checkboxes de cada linha usam form="wl-review" */}
      <div className="panel flex flex-col gap-3 p-4">
        <ActionForm id="wl-review" action={waitlistReviewAction} className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-bold">Marcados:</span>
          {[["approve", "Aprovar"], ["reject", "Recusar"], ["reset", "Voltar p/ pendente"]].map(([v, l], i) => (
            <label key={v} className="flex items-center gap-1.5 text-sm"><input type="radio" name="what" value={v} defaultChecked={i === 0} /> {l}</label>
          ))}
          <SubmitButton className="btn btn-sm" pending="Salvando…">Confirmar</SubmitButton>
        </ActionForm>
        <ActionForm action={waitlistReviewAction} hidden={{ what: "recommended" }}>
          <SubmitButton className="btn btn-ghost btn-sm" pending="Aprovando…">⭐ Aprovar todos os recomendados</SubmitButton>
          <p className="mt-1 text-xs text-mute">Recomendado = e-mail confirmado + mínimo de seguidores atingido + perfil pelo menos 60% preenchido.</p>
        </ActionForm>
      </div>

      <p className="text-sm text-mute">{rows.length} cadastro(s) {rows.length === 1000 && "(mostrando os 1.000 mais recentes)"}</p>
      <ul className="flex flex-col gap-3" data-testid="wl-rows">
        {rows.map((r) => (
          <li key={r.id} className="panel p-4" data-testid="wl-row" data-email={r.email}>
            <div className="flex items-start gap-3">
              <input type="checkbox" name="ids" value={r.id} form="wl-review" className="mt-1 size-5 shrink-0" aria-label={`Marcar ${r.name}`} disabled={r.status === "ATIVADO"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="mr-1">{r.kind === "BRAND" ? r.companyName : r.name}</b>
                  <span className="rounded-full bg-bg px-2 py-0.5 text-xs font-semibold ring-1 ring-line">{r.kind === "BRAND" ? "🏢 Marca" : "🎥 Criador"}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS[r.status]}`}>{r.status}</span>
                  {r.rec && <span className="rounded-full bg-ouro-soft px-2 py-0.5 text-xs font-bold text-ouro">⭐ recomendado</span>}
                  {r.below && <span className="rounded-full bg-alert-soft px-2 py-0.5 text-xs font-bold text-alert">abaixo de {compact(MIN_FOLLOWERS)}</span>}
                  {!r.confirmedAt && <span className="rounded-full bg-bg px-2 py-0.5 text-xs text-mute ring-1 ring-line">e-mail não confirmado</span>}
                  {r.guardian && <span className="rounded-full bg-violet-soft px-2 py-0.5 text-xs font-bold text-violet">menor · responsável</span>}
                </div>
                <p className="mt-1 break-words text-sm text-ink-soft">{r.kind === "BRAND" && <>{r.name} · </>}{r.email}{r.phone && <> · {r.phone}</>} · {r.city}/{r.state}</p>
                {r.socials.length > 0 && (
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                    {r.socials.map((s) => <a key={s.platform} href={socialUrl(s.platform, s.handle)} target="_blank" rel="noopener noreferrer" className="text-plum underline">{PLATFORM_LABEL[s.platform]} {s.handle}{s.followers ? ` · ${compact(s.followers)}` : ""}</a>)}
                    {r.kind === "INFLUENCER" && <b>Total {compact(r.followers)}</b>}
                  </p>
                )}
                <p className="mt-1 text-xs text-mute">
                  {r.kind === "INFLUENCER"
                    ? [r.niches.join(", "), r.contentTypes.join(", "), r.priceFrom && `a partir de ${brl(r.priceFrom)}`, r.acceptsBarter && "aceita permuta", r.inPerson && "presencial"].filter(Boolean).join(" · ")
                    : [r.segment, r.monthlyBudget && `verba ${brl(r.monthlyBudget)}/mês`, r.website].filter(Boolean).join(" · ")}
                </p>
                {(r.bio || r.lookingFor || r.campaignIdea) && <p className="mt-1 line-clamp-3 text-sm">{r.bio ?? [r.lookingFor, r.campaignIdea].filter(Boolean).join(" — ")}</p>}
                <p className="mt-1 text-xs text-mute">Perfil {r.pct}% · {r.refs} indicação(ões) · código {r.refCode}{r.referredBy && <> · indicado por {r.referredBy}</>} · entrou em {dateBR(r.createdAt)}</p>
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-mute">{r.adminNote ? `📝 ${r.adminNote}` : "Anotação"}</summary>
                  <ActionForm action={waitlistNoteAction} hidden={{ id: r.id }} className="mt-2 flex gap-2">
                    <input name="note" defaultValue={r.adminNote ?? ""} className="input min-w-0 flex-1" placeholder="Ex.: conferi o Instagram, números ok" />
                    <SubmitButton className="btn btn-ghost btn-sm" pending="…">Salvar</SubmitButton>
                  </ActionForm>
                </details>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* dia do lançamento */}
      <section className="panel flex flex-col gap-3 border-2 border-brand p-5" data-testid="wl-activate">
        <h2 className="display text-xl font-bold">🚀 Ativar contas (dia do lançamento)</h2>
        <p className="text-sm text-ink-soft">Cria a conta de cada cadastro <b>APROVADO com e-mail confirmado</b> ({ready} prontos agora), com o perfil já preenchido, e manda o e-mail &ldquo;Sua conta está pronta, crie sua senha&rdquo;.
          Menores recebem o pedido de autorização do responsável. Quem indicou alguém que virou conta ganha 7 dias de destaque grátis. Pode clicar mais de uma vez: quem já foi ativado é ignorado.</p>
        <p className="text-xs text-mute">Antes: confira se o envio de e-mails (Resend) está funcionando e desligue o WAITLIST_MODE na Vercel para abrir o cadastro normal.</p>
        <ActionForm action={waitlistActivateAction} className="flex flex-col gap-2 sm:flex-row">
          <input name="confirm" className="input sm:max-w-[12rem]" placeholder="Digite ATIVAR" autoComplete="off" />
          <SubmitButton className="btn btn-vivid" pending="Criando contas…">Ativar {ready} conta(s)</SubmitButton>
        </ActionForm>
      </section>

      <section className="panel flex flex-col gap-3 p-5" data-testid="wl-purge">
        <h2 className="display text-lg font-bold">🗑 Encerrar a lista de espera</h2>
        <p className="text-sm text-ink-soft">Depois do lançamento, apague todos os pré-cadastros. Quem foi ativado continua com a conta normal; o resto é descartado (LGPD: não guardamos dados sem finalidade).
          <b> Baixe o CSV antes</b> se quiser guardar os contatos de quem ficou abaixo do mínimo para avisar depois.</p>
        <ActionForm action={waitlistPurgeAction} className="flex flex-col gap-2 sm:flex-row">
          <input name="confirm" className="input sm:max-w-[14rem]" placeholder="Digite APAGAR LISTA" autoComplete="off" />
          <SubmitButton className="btn btn-ghost" pending="Apagando…">Apagar todos os pré-cadastros</SubmitButton>
        </ActionForm>
      </section>
      <p className="text-sm"><Link href="/lista-de-espera" className="text-plum underline" target="_blank">Ver a página pública da lista →</Link></p>
    </div>
  );
}
