// Uma conversa entre dois criadores (convite de collab)
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadThread } from "@/lib/peer";
import { dateBR } from "@/lib/constants";
import { Avatar } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { AutoRefresh } from "@/components/auto-refresh";
import { peerAnswerAction, peerCloseAction, peerSendAction } from "@/app/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conversa" };

export default async function Conversa({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser("INFLUENCER");
  const { id } = await params;
  const data = await loadThread(me, id);
  if (!data) notFound();
  const { t, from, to, msgs } = data;
  const other = from.id === me.id ? to : from;
  const incoming = t.toUserId === me.id;
  const names = new Map([[from.id, from.name], [to.id, to.name]]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href="/conversas" className="text-sm font-semibold text-brand-deep">← Conversas</Link>
      <header className="panel flex flex-wrap items-center gap-3 p-4">
        <Avatar name={other.name} src={other.avatarUrl} size={48} />
        <div className="min-w-0 flex-1">
          <Link href={`/influenciadores/${other.id}`} className="font-bold hover:text-brand-deep">{other.name}</Link>
          <p className="text-sm text-mute">{other.influencer?.handle} · {other.city}/{other.state}</p>
        </div>
        {t.status === "ACEITO" && (
          <ActionForm action={peerCloseAction} hidden={{ id: t.id }}><button className="btn btn-ghost btn-sm">Encerrar conversa</button></ActionForm>
        )}
      </header>

      <section className="rounded-2xl border-l-4 border-pink bg-pink-soft/60 p-4">
        <p className="text-xs font-bold uppercase text-pink">Ideia do collab · {incoming ? `${from.name} convidou você` : "seu convite"}</p>
        <p className="mt-1 whitespace-pre-line">{t.topic}</p>
      </section>

      {t.status === "PENDENTE" && (incoming ? (
        <div className="panel flex flex-wrap items-center gap-3 p-4">
          <p className="min-w-0 flex-1 text-sm">Topa conversar sobre essa ideia? Se aceitar, o chat abre para vocês dois.</p>
          <ActionForm action={peerAnswerAction} hidden={{ id: t.id, accept: "1" }}><SubmitButton className="btn" pending="…">Aceitar</SubmitButton></ActionForm>
          <ActionForm action={peerAnswerAction} hidden={{ id: t.id, accept: "0" }}><button className="btn btn-ghost">Recusar</button></ActionForm>
        </div>
      ) : <p className="panel p-4 text-sm text-mute">Convite enviado. O chat abre quando {other.name.split(" ")[0]} aceitar.</p>)}
      {(t.status === "RECUSADO" || t.status === "ENCERRADO") && <p className="panel p-4 text-sm text-mute">{t.status === "RECUSADO" ? "O convite foi recusado." : "Esta conversa foi encerrada."}</p>}

      {(t.status === "ACEITO" || msgs.length > 0) && (
        <section className="panel flex flex-col p-0" aria-label="Chat entre criadores">
          {t.status === "ACEITO" && <AutoRefresh seconds={8} />}
          <ul className="flex max-h-[480px] flex-col gap-2 overflow-y-auto bg-brand-soft/60 p-4">
            {msgs.length === 0 && <li className="text-center text-sm text-mute">Comecem pela ideia: rede, formato e data.</li>}
            {msgs.map((m) => {
              const self = m.senderId === me.id;
              return (
                <li key={m.id} className={`flex ${self ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm ${self ? "bg-brand-deep text-white" : "bg-white shadow-sm"}`}>
                    {!self && <p className="text-xs font-bold text-plum">{names.get(m.senderId)}</p>}
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                    <p className={`mt-0.5 text-[.65rem] ${self ? "text-white/70" : "text-mute"}`} suppressHydrationWarning>{dateBR(m.createdAt, true)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          {t.status === "ACEITO" && (
            <ActionForm action={peerSendAction} hidden={{ id: t.id }} className="flex gap-2 border-t border-line p-3">
              <label htmlFor="pmsg" className="sr-only">Mensagem</label>
              <input id="pmsg" name="text" required autoComplete="off" className="input" placeholder="Escreva sua mensagem…" />
              <SubmitButton className="btn" pending="…">Enviar</SubmitButton>
            </ActionForm>
          )}
        </section>
      )}
      <p className="text-center text-xs text-mute">Para fechar com uma MARCA, use sempre a parceria na Influ: contrato e pagamento protegido para os dois.</p>
    </div>
  );
}
