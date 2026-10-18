// CONVERSAS ENTRE CRIADORES: convites de collab recebidos e enviados
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { myThreads } from "@/lib/peer";
import { planLimits } from "@/lib/plans";
import { dateBR } from "@/lib/constants";
import { Avatar, Empty, PageTitle } from "@/components/ui";

export const metadata = { title: "Conversas com criadores" };
const LABEL: Record<string, [string, string]> = {
  PENDENTE: ["Esperando resposta", "bg-alert-soft text-alert"], ACEITO: ["Aberta", "bg-jade-soft text-jade"],
  RECUSADO: ["Recusado", "bg-bg text-mute"], ENCERRADO: ["Encerrada", "bg-bg text-mute"],
};

export default async function Conversas() {
  const me = await requireUser("INFLUENCER");
  if (!me.influencer) redirect("/painel");
  const list = await myThreads(me);
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Conversas com criadores" sub={`Para combinar collabs entre criadores. Abre só quando o convidado aceita. Você pode enviar ${planLimits(me).peerInvites} convites por semana.`} />
      <p className="mb-4 rounded-2xl bg-brand-soft p-3 text-sm text-ink-soft">
        Para convidar alguém, abra o perfil do criador e toque em <b>🤝 Convidar para collab</b>. Telefones, e-mails, @ e links são ocultados, como no chat das parcerias.
      </p>
      {!list.length ? <Empty title="Nenhuma conversa ainda" text="Encontre criadores do seu nível e convide para um collab." href="/explorar?tab=influenciadores" cta="Ver criadores" /> : (
        <ul className="panel divide-y divide-line">
          {list.map((t) => (
            <li key={t.id}>
              <Link href={`/conversas/${t.id}`} className="flex items-center gap-3 p-4 hover:bg-bg">
                <Avatar name={t.other.name} src={t.other.avatarUrl} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{t.other.name} <span className="text-xs font-normal text-mute">· {t.incoming ? "convidou você" : "você convidou"}</span></span>
                  <span className="block truncate text-sm text-mute">{t.topic}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${LABEL[t.status][1]}`}>{LABEL[t.status][0]}</span>
                  <span className="text-xs text-mute">{dateBR(t.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
