// Página da collab: vagas, participantes (cada um com sua parceria) e o chat do grupo.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCollab, canSeeGroup, collabMessagesOf } from "@/lib/collabs";
import { TIERS, brl, compact, dateBR, PLATFORM_LABEL, STATUS_INFO } from "@/lib/constants";
import { Avatar, Medal, StatusPill } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { AutoRefresh } from "@/components/auto-refresh";
import { collabApplyAction, collabMessageAction, collabToggleAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function CollabPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  const c = await getCollab(id);
  if (!c) notFound();
  const mine = c.brandId === me.id;
  const inGroup = canSeeGroup(c, me);
  const myDeal = c.members.find((m) => m.influencerId === me.id);
  const msgs = inGroup ? await collabMessagesOf(c.id) : [];
  const canApply = me.role === "INFLUENCER" && !myDeal && c.open && !c.full && !!me.influencer && !me.influencer.seed && TIERS.indexOf(me.influencer.tier) <= TIERS.indexOf(c.tier);
  const company = c.brand.brand?.companyName ?? c.brand.name;

  return (
    <div className="flex flex-col gap-6">
      <section className="hero rounded-[28px] p-6 sm:p-8">
        <div className="hero-blob hero-blob-2" aria-hidden /><div className="hero-blob hero-blob-4" aria-hidden />
        <span className="badge bg-white/25 text-white">🎉 Evento em grupo · {PLATFORM_LABEL[c.platform] ?? c.platform}</span>
        <h1 className="mt-2 text-[2rem] font-extrabold leading-tight sm:text-[2.5rem]">{c.title}</h1>
        <p className="mt-1 flex items-center gap-2 text-white/90"><Avatar name={company} src={c.brand.avatarUrl} size={26} /> {company}{c.city ? ` · ${c.city}/${c.state}` : ""}{c.eventDate ? ` · dia ${dateBR(c.eventDate)}` : ""}</p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <p className="display text-3xl font-extrabold">{brl(c.amountPerSlot)}<span className="text-base font-semibold text-white/80"> por criador</span></p>
          <div className="min-w-48 flex-1">
            <p className="text-sm font-semibold">{c.filled} de {c.slots} vagas fechadas</p>
            <div className="mt-1 flex gap-1">{Array.from({ length: c.slots }, (_, i) => <span key={i} className={`h-2.5 flex-1 rounded-full ${i < c.filled ? "bg-white" : "bg-white/30"}`} />)}</div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          <section className="panel p-5">
            {c.description && <p className="whitespace-pre-wrap text-ink-soft">{c.description}</p>}
            <h2 className="mt-3 font-bold">Cada criador entrega</h2>
            <p className="whitespace-pre-wrap text-sm">{c.deliverables}</p>
          </section>

          {/* chat do grupo: só marca e participantes */}
          <section className="panel flex flex-col p-0" aria-label="Chat do grupo">
            <div className="border-b border-line p-4"><h2 className="font-bold">💬 Chat do grupo</h2>
              <p className="text-xs text-mute">Combinem data, horário, hashtag e roteiro. Telefones e e-mails são ocultados, como no chat da parceria.</p></div>
            {inGroup ? (
              <>
                <AutoRefresh seconds={8} />
                <ul className="flex max-h-[420px] flex-col gap-2 overflow-y-auto bg-brand-soft/60 p-4">
                  {msgs.length === 0 && <li className="text-center text-sm text-mute">Ninguém escreveu ainda. Que tal começar com a data e o horário?</li>}
                  {msgs.map((m) => {
                    const self = m.senderId === me.id;
                    return (
                      <li key={m.id} className={`flex ${self ? "justify-end" : "justify-start"} gap-2`}>
                        {!self && <Avatar name={m.company ?? m.name} src={m.avatarUrl} size={28} />}
                        <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${self ? "bg-brand-deep text-white" : "bg-white shadow-sm"}`}>
                          {!self && <p className="text-xs font-bold text-plum">{m.company ?? m.name}{m.senderId === c.brandId ? " · marca" : ""}</p>}
                          <p className="whitespace-pre-wrap break-words">{m.content}</p>
                          <p className={`mt-0.5 text-[.65rem] ${self ? "text-white/70" : "text-mute"}`} suppressHydrationWarning>{dateBR(m.createdAt, true)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {me.role !== "ADMIN" && (
                  <ActionForm action={collabMessageAction} hidden={{ collabId: c.id }} className="flex gap-2 border-t border-line p-3">
                    <label htmlFor="gmsg" className="sr-only">Mensagem para o grupo</label>
                    <input id="gmsg" name="content" required autoComplete="off" className="input" placeholder="Mensagem para o grupo…" />
                    <SubmitButton className="btn" pending="…">Enviar</SubmitButton>
                  </ActionForm>
                )}
              </>
            ) : <p className="p-4 text-sm text-mute">O chat do grupo aparece para quem entrar na collab.</p>}
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          {canApply && (
            <ActionForm action={collabApplyAction} hidden={{ collabId: c.id }} className="rounded-[20px] border border-pink/30 bg-pink-soft p-4">
              <p className="font-bold">Quero participar</p>
              <p className="text-xs text-ink-soft">Abre uma proposta com a marca. Fechou o contrato, você entra no grupo. Conta como 1 candidatura do dia.</p>
              <textarea name="message" className="input mt-2" placeholder="Por que você combina com esta ação?" />
              <SubmitButton className="btn btn-vivid mt-2 w-full" pending="Enviando…">Candidatar-me</SubmitButton>
            </ActionForm>
          )}
          {myDeal && <Link href={`/parcerias/${myDeal.dealId}`} className="btn w-full">Abrir minha parceria nesta collab</Link>}
          {mine && (
            <form action={collabToggleAction} className="panel p-4 text-sm">
              <input type="hidden" name="collabId" value={c.id} />
              <p className="font-bold">{c.open ? "Recebendo candidaturas" : "Collab fechada para novos"}</p>
              <button className="mt-2 font-semibold text-brand-deep underline">{c.open ? "Parar de receber candidaturas" : "Reabrir candidaturas"}</button>
            </form>
          )}
          <section className="panel p-4">
            <h2 className="mb-2 font-bold">Criadores ({c.members.length})</h2>
            {c.members.length === 0 && <p className="text-sm text-mute">Ainda sem candidatos.</p>}
            <ul className="flex flex-col gap-2">
              {c.members.map((m) => (
                <li key={m.dealId} className="flex items-center gap-2">
                  <Avatar name={m.name} src={m.avatarUrl} size={36} />
                  <span className="min-w-0 flex-1">
                    <Link href={`/influenciadores/${m.influencerId}`} className="block truncate text-sm font-bold hover:text-brand-deep">{m.name}</Link>
                    <span className="block truncate text-xs text-mute">{m.handle} · {compact(m.followers)}{m.reach ? ` · alcançou ${compact(m.reach)}` : ""}</span>
                  </span>
                  {mine || m.influencerId === me.id ? <Link href={`/parcerias/${m.dealId}`}><StatusPill status={m.status} /></Link> : <span className="text-xs text-mute">{m.contracted ? "✓ confirmado" : STATUS_INFO[m.status].label}</span>}
                </li>
              ))}
            </ul>
          </section>
          <Medal tier={c.tier} />
        </aside>
      </div>
    </div>
  );
}
