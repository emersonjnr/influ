// Aba "Agência" do influenciador: ver quem gerencia, aceitar convite, entrar por código ou sair.
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { membershipOf, activeLink, MAX_AGENCY_PCT } from "@/lib/agency";
import { SplitPreview } from "@/components/split-preview";
import { dateBR } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { joinAgencyAction, respondAgencyInviteAction, endAgencyAction, agencyPermissionsAction, proposeSplitAction, answerSplitAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function PerfilAgencia() {
  const me = await requireUser();
  if (me.role !== "INFLUENCER") redirect("/perfil");
  const m = await membershipOf(me.id);
  const link = m?.status === "ATIVO" ? await activeLink(me.id) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="panel p-5">
        <h2 className="display text-lg font-bold">Agência</h2>
        <p className="text-sm text-mute">
          Se você é agenciado, conecte sua agência. Ela passa a ver seu desempenho e acompanhar suas parcerias,
          e seu perfil mostra o selo <b>“Gerenciado por”</b>. Você continua negociando, assinando e recebendo normalmente, e pode sair quando quiser.
        </p>
      </div>

      {m?.status === "ATIVO" && (
        <div className="panel flex flex-wrap items-center gap-4 p-5">
          <span className="grid size-12 place-items-center rounded-2xl bg-violet-soft text-2xl">🏢</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Gerenciado por <Link href={`/agencias/${m.agencyId}`} className="text-violet underline">{m.agencyName}</Link></p>
            <p className="text-sm text-mute">Desde {m.acceptedAt ? dateBR(m.acceptedAt) : "—"}</p>
          </div>
          <form action={endAgencyAction}>
            <input type="hidden" name="memberId" value={m.id} />
            <button className="btn btn-danger btn-sm">Sair da agência</button>
          </form>
        </div>
      )}

      {link && (
        <ActionForm action={agencyPermissionsAction} className="panel flex flex-col gap-3 p-5">
          <h3 className="font-bold">O que a agência pode fazer por você</h3>
          <label className="flex items-start gap-3 rounded-xl bg-bg p-3">
            <input type="checkbox" name="canNegotiate" defaultChecked={link.canNegotiate} className="mt-1 size-5 accent-plum" />
            <span><b>Negociar por mim</b><br /><span className="text-sm text-mute">Conversar com as marcas, propor e aceitar valores, gerar o contrato e enviar a entrega.</span></span>
          </label>
          <label className="flex items-start gap-3 rounded-xl bg-bg p-3">
            <input type="checkbox" name="canSign" defaultChecked={link.canSign} className="mt-1 size-5 accent-plum" />
            <span><b>Assinar contratos por mim</b><br /><span className="text-sm text-mute">Só vale se “negociar” estiver ligado. A assinatura fica registrada como feita pela agência, com a sua autorização.</span></span>
          </label>
          <p className="text-xs text-mute">👀 Você sempre vê tudo o que a agência faz nas suas parcerias e recebe um aviso a cada passo. O pagamento cai sempre na <b>sua</b> carteira (menos a parte combinada da agência). Dá para desligar a qualquer momento.</p>
          <SubmitButton className="btn self-start" pending="Salvando…">Salvar permissões</SubmitButton>
        </ActionForm>
      )}

      {link && (
        <section className="panel flex flex-col gap-3 p-5">
          <h3 className="font-bold">Divisão do valor das parcerias</h3>
          <p className="text-sm text-mute">
            Quanto de cada parceria vai para a agência. Só vale com o <b>sim dos dois</b> e entra nos contratos gerados depois do acordo
            (as parcerias que já têm contrato não mudam).
          </p>
          <p className="text-sm">Combinado hoje: <b>{link.splitPct === null ? "nenhuma divisão (100% seu, menos a taxa da Influ)" : `${link.splitPct}% para a agência`}</b>
            {link.splitAgreedAt && <span className="text-mute"> · desde {dateBR(link.splitAgreedAt)}</span>}</p>
          <SplitPreview pct={link.splitPct ?? 0} />
          {link.proposedPct !== null && (
            link.proposedBy === "AGENCIA" ? (
              <form action={answerSplitAction} className="rounded-2xl border border-violet/40 bg-violet-soft p-4">
                <input type="hidden" name="memberId" value={link.id} />
                <p className="font-bold">📩 {link.agencyName} propôs ficar com {link.proposedPct}% de cada parceria</p>
                <div className="mt-2"><SplitPreview pct={link.proposedPct} /></div>
                <div className="mt-3 flex gap-2">
                  <button name="answer" value="aceitar" className="btn btn-vivid">Aceitar {link.proposedPct}%</button>
                  <button name="answer" value="recusar" className="btn btn-ghost">Recusar</button>
                </div>
              </form>
            ) : <p className="rounded-xl bg-bg p-3 text-sm">Você propôs <b>{link.proposedPct}%</b>. Aguardando a agência responder.</p>
          )}
          <ActionForm action={proposeSplitAction} hidden={{ memberId: link.id }} className="flex flex-wrap items-end gap-2">
            <label className="field w-40"><span>Propor outro %</span>
              <input name="pct" type="number" min={0} max={MAX_AGENCY_PCT} step={1} required className="input" placeholder="ex.: 15" /></label>
            <SubmitButton className="btn btn-ghost" pending="Enviando…">Enviar proposta</SubmitButton>
          </ActionForm>
        </section>
      )}

      {m?.status === "PENDENTE" && (
        <div className="panel border-violet/40 bg-violet-soft p-5">
          <p className="font-bold">📩 {m.agencyName} convidou você para o time</p>
          <p className="text-sm text-ink-soft">Se aceitar, a agência acompanha suas parcerias e vê seus números.</p>
          <form action={respondAgencyInviteAction} className="mt-3 flex gap-2">
            <input type="hidden" name="memberId" value={m.id} />
            <button name="answer" value="aceitar" className="btn btn-vivid">Aceitar convite</button>
            <button name="answer" value="recusar" className="btn btn-ghost">Recusar</button>
          </form>
        </div>
      )}

      {m?.status !== "ATIVO" && (
        <ActionForm action={joinAgencyAction} className="panel flex flex-col gap-3 p-5">
          <p className="font-bold">Tem o código da sua agência?</p>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="code">Código da agência</label>
            <input id="code" name="code" required placeholder="AG-XXXXXX" className="input uppercase" autoComplete="off" />
            <SubmitButton className="btn" pending="Entrando…">Entrar no time</SubmitButton>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
