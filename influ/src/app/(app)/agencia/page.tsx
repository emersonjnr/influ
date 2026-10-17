// Painel da agência: o time inteiro, os números de cada um e o que está acontecendo agora.
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { agencyDashboard } from "@/lib/agency";
import { brl, compact, STATUS_INFO, dateBR, dealPrice } from "@/lib/constants";
import { Avatar, Medal, StatusPill } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CopyButton } from "@/components/copy-button";
import { agencyInviteAction, endAgencyAction, proposeSplitAction, answerSplitAction } from "@/app/actions";
import { MAX_AGENCY_PCT } from "@/lib/agency";
import { appUrl } from "@/lib/email";
import { onboardingFor } from "@/lib/onboarding";
import { OnboardingCard } from "@/components/onboarding-card";

export const metadata = { title: "Meu time" };
export const dynamic = "force-dynamic";

const pct = (v: number | null) => (v === null ? "—" : `${v}%`);

export default async function Agencia() {
  const me = await requireUser("AGENCY");
  if (!me.agency) return <p className="panel p-6">Perfil da agência não encontrado.</p>;
  const [{ members, totals, recent }, ob] = await Promise.all([agencyDashboard(me.id), onboardingFor(me)]);
  const active = members.filter((m) => m.status === "ATIVO");
  const pending = members.filter((m) => m.status === "PENDENTE");
  const signupLink = `${appUrl()}/cadastro?tipo=INFLUENCER`;

  return (
    <div className="flex flex-col gap-6">
      {/* cabeçalho colorido com o código da agência */}
      <section id="convidar" className="hero scroll-mt-24 rounded-[28px] p-6 sm:p-8">
        <div className="hero-blob hero-blob-1" aria-hidden /><div className="hero-blob hero-blob-2" aria-hidden />
        <p className="text-sm font-semibold text-white/80">Painel da agência</p>
        <h1 className="mt-1 text-[2.1rem] font-extrabold leading-tight sm:text-[2.6rem]">{me.agency.agencyName}</h1>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl bg-white/15 p-4 ring-1 ring-white/30 backdrop-blur">
            <p className="text-sm text-white/85">Código para seus influenciadores entrarem no time</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span className="display text-[1.9rem] font-extrabold tracking-wider">{me.agency.inviteCode}</span>
              <CopyButton text={me.agency.inviteCode} />
            </div>
            <p className="mt-2 text-xs text-white/80">Eles digitam em <b>Meu painel → Agência</b>. Quem ainda não tem conta se cadastra em {signupLink.replace(/^https?:\/\//, "")}.</p>
          </div>
          <ActionForm action={agencyInviteAction} className="rounded-2xl bg-white p-4 text-ink">
            <p className="font-bold">Convidar pelo e-mail</p>
            <p className="text-xs text-mute">A pessoa recebe o convite e aceita no app.</p>
            <div className="mt-2 flex gap-2">
              <input name="email" type="email" required placeholder="email@doinfluenciador.com" className="input" />
              <SubmitButton className="btn btn-vivid !h-auto px-4" pending="Enviando…">Convidar</SubmitButton>
            </div>
          </ActionForm>
        </div>
      </section>

      {ob && <OnboardingCard data={ob} name={me.name} />}

      {totals && (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            ["Influenciadores no time", String(totals.members)],
            ["Seguidores somados", compact(totals.followers)],
            ["Parcerias em andamento", String(totals.active)],
            ["Concluídas (90 dias)", String(totals.done90)],
            ["Recebido pelo time (90 dias)", brl(totals.earned90)],
          ].map(([l, v]) => (
            <div key={l} className="panel p-4"><dt className="text-xs font-semibold text-mute">{l}</dt><dd className="display mt-1 text-2xl font-extrabold">{v}</dd></div>
          ))}
        </dl>
      )}

      <section id="time" className="scroll-mt-24">
        <h2 className="mb-3 text-xl font-bold">Seu time</h2>
        {!active.length && (
          <div className="panel p-8 text-center">
            <p className="text-4xl">👥</p>
            <p className="mt-2 font-bold">Nenhum influenciador no time ainda</p>
            <p className="text-sm text-mute">Compartilhe o código acima ou convide pelo e-mail.</p>
          </div>
        )}
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {active.map((m) => (
            <li key={m.memberId} className="panel p-4">
              <div className="flex items-center gap-3">
                <Avatar name={m.name} src={m.avatarUrl} size={48} />
                <div className="min-w-0 flex-1">
                  <Link href={`/influenciadores/${m.userId}`} className="block truncate font-bold hover:text-brand-deep">{m.name}</Link>
                  <p className="truncate text-xs text-mute">{m.handle} · {compact(m.followers)} seguidores · {m.city}/{m.state}</p>
                </div>
                <Medal tier={m.tier} />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                {[
                  ["Ativas", String(m.stats!.active)], ["Feitas 90d", String(m.stats!.done90)], ["Recebido 90d", brl(m.stats!.earned90)],
                  ["Responde", pct(m.stats!.responseRate)], ["No prazo", pct(m.stats!.onTimeRate)], ["Nota", m.reviews ? `★ ${m.rating.toFixed(1)}` : "—"],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-bg px-1 py-2"><dd className="text-sm font-extrabold">{v}</dd><dt className="text-[.68rem] text-mute">{l}</dt></div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`badge ${m.canNegotiate ? "bg-jade-soft text-jade" : "bg-bg text-mute"}`}>{m.canNegotiate ? "✓ Negocia por ele" : "Só acompanha"}</span>
                {m.canNegotiate && <span className={`badge ${m.canSign ? "bg-jade-soft text-jade" : "bg-bg text-mute"}`}>{m.canSign ? "✓ Assina por ele" : "Ele assina"}</span>}
                <span className="badge bg-violet-soft text-violet">Divisão: {m.splitPct === null ? "não combinada" : `${m.splitPct}% agência`}</span>
              </div>
              {m.proposedPct !== null && m.proposedBy === "INFLUENCER" ? (
                <form action={answerSplitAction} className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-violet-soft p-2 text-sm">
                  <input type="hidden" name="memberId" value={m.memberId} />
                  <span className="flex-1">{m.name.split(" ")[0]} propôs <b>{m.proposedPct}%</b> para a agência.</span>
                  <button name="answer" value="aceitar" className="btn btn-sm">Aceitar</button>
                  <button name="answer" value="recusar" className="btn btn-ghost btn-sm">Recusar</button>
                </form>
              ) : m.proposedPct !== null ? (
                <p className="mt-2 rounded-xl bg-bg p-2 text-xs text-mute">Sua proposta de {m.proposedPct}% está aguardando {m.name.split(" ")[0]} aceitar.</p>
              ) : (
                <ActionForm action={proposeSplitAction} hidden={{ memberId: m.memberId }} className="mt-2 flex items-center gap-2">
                  <label className="sr-only" htmlFor={`pct-${m.memberId}`}>Porcentagem da agência</label>
                  <input id={`pct-${m.memberId}`} name="pct" type="number" min={0} max={MAX_AGENCY_PCT} required placeholder="% da agência" className="input !h-9 w-36 text-sm" />
                  <SubmitButton className="btn btn-ghost btn-sm" pending="…">Propor divisão</SubmitButton>
                </ActionForm>
              )}
              <div className="mt-3 flex items-center justify-between text-xs text-mute">
                <span>No time desde {m.since ? dateBR(m.since) : "—"} · {m.views} visitas ao perfil</span>
                <form action={endAgencyAction}><input type="hidden" name="memberId" value={m.memberId} />
                  <button className="font-semibold text-danger hover:underline">Remover</button></form>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {pending.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-bold">Convites aguardando resposta</h2>
          <ul className="panel divide-y divide-line">
            {pending.map((m) => (
              <li key={m.memberId} className="flex items-center gap-3 p-3">
                <Avatar name={m.name} src={m.avatarUrl} size={36} />
                <span className="min-w-0 flex-1 truncate"><b>{m.name}</b> <span className="text-sm text-mute">· convidado em {dateBR(m.invitedAt)}</span></span>
                <form action={endAgencyAction}><input type="hidden" name="memberId" value={m.memberId} />
                  <button className="btn btn-ghost btn-sm">Cancelar convite</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <h2 className="mb-1 text-xl font-bold">O que está acontecendo</h2>
          <p className="mb-3 text-sm text-mute">Você acompanha as conversas e etapas. Quem negocia, assina e recebe é o próprio influenciador.</p>
          <ul className="panel divide-y divide-line">
            {recent.map((d) => (
              <li key={d.id}>
                <Link href={`/parcerias/${d.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 hover:bg-brand-soft">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{d.title}</span>
                    <span className="block truncate text-xs text-mute">{d.influencer.name} com {d.brand.brand?.companyName ?? d.brand.name} · {STATUS_INFO[d.status].label}</span>
                  </span>
                  <span className="font-bold text-jade">{dealPrice(d)}</span>
                  <StatusPill status={d.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
