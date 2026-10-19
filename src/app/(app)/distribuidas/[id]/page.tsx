// Uma campanha distribuída: PAINEL para a marca (vagas, entregas em lote, verba, alcance) ou OFERTA para o criador.
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, deals, distributedApplications } from "@/db";
import { requireUser } from "@/lib/auth";
import { getDistributed, eligibility, tierLabels } from "@/lib/distributed";
import { PLATFORM_LABEL, STATUS_INFO, TIER_INFO, brl, compact, dateBR, platformFee } from "@/lib/constants";
import { Avatar, Medal, PageTitle, StatusPill } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ProductGrid } from "@/components/product-grid";
import { AutoRefresh } from "@/components/auto-refresh";
import { answerDistributedAppsAction, distributedBulkAction, joinDistributedAction } from "@/app/actions";
import type { Tier } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function Distribuida({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nova?: string }> }) {
  const me = await requireUser();
  const { id } = await params; const sp = await searchParams;
  const data = await getDistributed(id);
  if (!data) notFound();
  const { dc, brand, products, members, apps, stats } = data;
  const owner = dc.brandId === me.id || me.role === "ADMIN";
  const company = brand.brand?.companyName ?? brand.name;

  if (!owner) {
    if (me.role !== "INFLUENCER") notFound();
    const mine = await db.query.deals.findFirst({ where: and(eq(deals.distributedId, id), eq(deals.influencerId, me.id)) });
    const myApp = await db.query.distributedApplications.findFirst({ where: and(eq(distributedApplications.distributedId, id), eq(distributedApplications.influencerId, me.id)) });
    const why = eligibility(dc, me) ?? (stats.left <= 0 ? "As vagas acabaram." : null);
    const net = dc.amountPerSlot - platformFee(dc.amountPerSlot);
    return (
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
        <article className="panel overflow-hidden p-5 sm:p-7">
          {dc.imageUrl && <img src={dc.imageUrl} alt="" className="-mx-5 -mt-5 mb-5 aspect-[16/7] w-[calc(100%+2.5rem)] max-w-none object-cover sm:-mx-7 sm:-mt-7 sm:w-[calc(100%+3.5rem)]" />}
          <Link href={`/marcas/${dc.brandId}`} className="flex items-center gap-3 hover:text-plum"><Avatar name={company} src={brand.avatarUrl} size={42} /><b>{company}</b></Link>
          <p className="mt-4 text-xs font-bold uppercase tracking-wide text-brand-deep">📣 Divulgação em escala · {dc.slots} criadores</p>
          <h1 className="text-[1.9rem] font-bold leading-tight">{dc.title}</h1>
          {dc.summary && <p className="mt-1 text-lg font-semibold text-ink-soft">{dc.summary}</p>}
          <p className="mt-4 whitespace-pre-line text-ink-soft">{dc.description}</p>
          <h2 className="mt-6 text-lg font-bold">O que cada criador entrega</h2>
          <p className="mt-1 whitespace-pre-line text-ink-soft">{dc.deliverables}</p>
          {products.length > 0 && <><h2 className="mt-6 text-lg font-bold">Produtos</h2><ProductGrid items={products.filter((p) => p.active)} /></>}
          <p className="mt-5 text-sm text-mute">Redes: {dc.platforms.map((p) => PLATFORM_LABEL[p]).join(", ")} · níveis {tierLabels(dc.targetTiers)} · {dc.state ? `${dc.city ? `${dc.city}/` : ""}${dc.state}` : "todo o Brasil"} · publicar em até {dc.deadlineDays} dias depois de entrar.</p>
        </article>
        <aside className="flex flex-col gap-3 lg:sticky lg:top-24 lg:self-start">
          <div className="panel p-5">
            <p className="text-sm text-mute">Você recebe</p>
            <p className="display text-3xl font-bold text-jade">{brl(net)}</p>
            <p className="text-xs text-mute">{brl(dc.amountPerSlot)} por vaga, já depositados pela marca, menos a taxa Influ ({brl(platformFee(dc.amountPerSlot))}).</p>
            <p className="mt-2 text-sm font-semibold">{stats.left} de {dc.slots} vagas restantes</p>
            {mine ? <Link href={`/parcerias/${mine.id}`} className="btn mt-4 w-full">Abrir minha vaga</Link>
              : myApp ? <p className="mt-4 rounded-xl bg-bg p-3 text-sm">{myApp.status === "PENDENTE" ? "⏳ Candidatura enviada. A marca escolhe e você recebe um aviso." : myApp.status === "RECUSADA" ? "Sua candidatura não foi escolhida desta vez." : "Aprovada!"}</p>
              : why ? <p className="mt-4 rounded-xl bg-alert-soft p-3 text-sm text-alert" data-testid="dist-why">{why}</p>
              : (
                <ActionForm action={joinDistributedAction} hidden={{ id: dc.id }} className="mt-4 flex flex-col gap-2">
                  {dc.approval === "MANUAL" && <label className="field"><span>Por que você combina? (opcional)</span><textarea name="message" className="input" rows={2} /></label>}
                  <details className="rounded-xl bg-bg p-2 text-xs"><summary className="cursor-pointer font-semibold">Ler o termo de adesão</summary>
                    <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap font-sans text-ink-soft">{dc.contractText}</pre></details>
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="aceite" className="mt-0.5 size-4 accent-brand" required /> Li e assino o termo de adesão.</label>
                  <SubmitButton className="btn btn-money w-full" pending="Entrando…">{dc.approval === "AUTO" ? "Assinar e entrar na campanha" : "Assinar e me candidatar"}</SubmitButton>
                  <p className="text-center text-xs text-mute">{dc.approval === "AUTO" ? "Ao entrar, a vaga já começa paga." : "A marca escolhe os participantes."}</p>
                </ActionForm>
              )}
          </div>
        </aside>
      </div>
    );
  }

  // ======================= PAINEL DA MARCA =======================
  const pendingApps = apps.filter((x) => x.a.status === "PENDENTE");
  const now = new Date();
  const cpm = stats.views ? Math.round((stats.spent / stats.views) * 1000) : 0;
  return (
    <div className="flex flex-col gap-6">
      {stats.producing + stats.delivered > 0 && <AutoRefresh seconds={20} />}
      <PageTitle title={dc.title} sub={`Divulgação em escala · ${brl(dc.amountPerSlot)} por criador · níveis ${tierLabels(dc.targetTiers)} · ${dc.approval === "AUTO" ? "entrada automática" : "você escolhe os criadores"}`}
        action={<span className={`rounded-full px-3 py-1 text-sm font-bold ${dc.open ? "bg-jade-soft text-jade" : "bg-bg text-mute"}`}>{dc.open ? "Aberta" : `Encerrada em ${dateBR(dc.closedAt)}`}</span>} />
      {sp.nova && <p className="rounded-xl bg-jade-soft p-3 text-sm text-jade">Campanha publicada e verba de {brl(dc.funded)} reservada. Os criadores dos níveis escolhidos já estão vendo a oferta.</p>}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="dist-kpis">
        <Kpi label="Vagas preenchidas" value={`${stats.filled} de ${dc.slots}`} />
        <Kpi label="Entregas para aprovar" value={String(stats.delivered)} tone={stats.delivered ? "warn" : undefined} />
        <Kpi label="Concluídas (pagas)" value={String(stats.done)} />
        <Kpi label="Verba ainda livre" value={brl(stats.pool)} money />
        <Kpi label="Em produção" value={String(stats.producing)} />
        <Kpi label="Alcance comprovado" value={compact(stats.reach)} />
        <Kpi label="Visualizações" value={compact(stats.views)} />
        <Kpi label="Custo por mil views" value={cpm ? brl(cpm) : "—"} />
      </dl>

      <div className="flex flex-wrap gap-2">
        <ActionForm action={distributedBulkAction} hidden={{ id: dc.id, what: "approveAll" }}>
          <SubmitButton className="btn" pending="Aprovando…">✓ Aprovar entregas ({stats.delivered})</SubmitButton>
        </ActionForm>
        {dc.open && (
          <ActionForm action={distributedBulkAction} hidden={{ id: dc.id, what: "close" }} className="flex flex-wrap items-center gap-x-2">
            <SubmitButton className="btn btn-ghost" pending="Encerrando…">Encerrar e devolver</SubmitButton>
            <span className="text-xs text-mute">{brl(stats.pool)} não usados voltam para a carteira</span>
          </ActionForm>
        )}
      </div>

      {pendingApps.length > 0 && (
        <section className="panel p-5" data-testid="dist-apps">
          <h2 className="font-bold">Candidatos esperando ({pendingApps.length})</h2>
          <p className="text-sm text-mute">Marque e aprove vários de uma vez. Cada aprovado já recebe a vaga paga.</p>
          <ActionForm action={answerDistributedAppsAction} hidden={{ id: dc.id }} className="mt-3 flex flex-col gap-2">
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pendingApps.map(({ a, name, avatarUrl, handle, tier, followers, city, state }) => (
                <li key={a.id}>
                  <label className="flex items-start gap-3 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                    <input type="checkbox" name="apps" value={a.id} defaultChecked className="mt-1 accent-brand" />
                    <Avatar name={name} src={avatarUrl} size={36} />
                    <span className="min-w-0 flex-1 text-sm">
                      <Link href={`/influenciadores/${a.influencerId}`} className="font-bold hover:text-brand-deep">{name}</Link> <span className="text-mute">{handle}</span>
                      <span className="block text-xs text-mute">{TIER_INFO[tier as Tier].label} · {compact(followers)} seguidores · {city}/{state}</span>
                      {a.message && <span className="mt-1 block text-xs italic text-ink-soft">“{a.message}”</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                <input type="radio" name="decision" value="approve" defaultChecked className="accent-brand" />Aprovar os marcados</label>
              <label className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-danger has-[:checked]:bg-danger-soft">
                <input type="radio" name="decision" value="reject" className="accent-danger" />Recusar os marcados</label>
              <SubmitButton className="btn" pending="Salvando…">Confirmar</SubmitButton>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="panel overflow-hidden p-0">
        <h2 className="border-b border-line p-4 font-bold">Criadores na campanha ({members.length})</h2>
        {members.length ? (
          <ul className="divide-y divide-line" data-testid="dist-members">
            {members.map((m) => {
              const late = m.status === "EM_EXECUCAO" && m.deadline && m.deadline < now;
              return (
                <li key={m.dealId} className="flex flex-wrap items-center gap-3 p-3">
                  <Avatar name={m.name} src={m.avatarUrl} size={36} />
                  <div className="min-w-0 flex-1 basis-40">
                    <Link href={`/parcerias/${m.dealId}`} className="block truncate text-sm font-bold hover:text-brand-deep">{m.name} <span className="font-normal text-mute">{m.handle}</span></Link>
                    <p className="flex flex-wrap items-center gap-1 text-xs text-mute"><Medal tier={m.tier as Tier} /> {compact(m.followers)} seguidores · prazo {dateBR(m.deadline)}{m.reach ? ` · alcance ${compact(m.reach)}` : ""}</p>
                  </div>
                  {m.deliveryUrl && <a href={m.deliveryUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-xs font-semibold text-brand-deep underline">ver publicação</a>}
                  <StatusPill status={m.status} />
                  {late && (
                    <ActionForm action={distributedBulkAction} hidden={{ id: dc.id, what: "cancelLate", dealId: m.dealId }}>
                      <button className="text-xs font-semibold text-danger underline">Prazo vencido: cancelar e devolver</button>
                    </ActionForm>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <p className="p-4 text-sm text-mute">{dc.approval === "AUTO" ? "Ninguém entrou ainda. Os criadores dos níveis escolhidos já estão vendo a oferta." : "Aprove candidatos acima para preencher as vagas."}</p>}
      </section>
      <details className="panel p-4 text-sm"><summary className="cursor-pointer font-semibold">Termo de adesão assinado em {dateBR(dc.brandSignedAt, true)} · código {dc.contractHash.slice(0, 16)}…</summary>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-ink-soft">{dc.contractText}</pre></details>
      <p className="text-xs text-mute">Status: {Object.entries({ EM_EXECUCAO: stats.producing, ENTREGUE: stats.delivered, CONCLUIDA: stats.done, DISPUTA: stats.disputes, CANCELADA: stats.canceled }).filter(([, n]) => n).map(([k, n]) => `${STATUS_INFO[k as keyof typeof STATUS_INFO].label}: ${n}`).join(" · ") || "—"}</p>
    </div>
  );
}

function Kpi({ label, value, money, tone }: { label: string; value: string; money?: boolean; tone?: "warn" }) {
  return <div className={`panel min-w-0 p-3 ${tone ? "ring-2 ring-alert/40" : ""}`}><dt className="text-xs text-mute">{label}</dt><dd className={`display mt-1 text-[clamp(1rem,4.6vw,1.4rem)] font-bold [overflow-wrap:anywhere] ${money ? "text-jade" : ""}`}>{value}</dd></div>;
}
