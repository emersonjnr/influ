// DETALHE DA CONTA (admin): números, mensagens bloqueadas, histórico de moderação e as ações.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { accountDetail } from "@/lib/moderation-admin";
import { isBlocked } from "@/lib/account-status";
import { isMinor, ageFrom } from "@/lib/minors";
import { brl, dateBR, MAX_STRIKES } from "@/lib/constants";
import { Avatar, PageTitle, StatusPill } from "@/components/ui";
import { StatusBadge } from "@/components/admin-ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { grantProAction } from "@/app/actions";
import { isPro, planName } from "@/lib/plans";
import { warnUserAction, clearWarningsAction, suspendUserAction, banUserAction, reactivateUserAction, adminDeleteUserAction } from "@/app/actions";

export const metadata = { title: "Conta" };
export const dynamic = "force-dynamic";

const ACTION: Record<string, string> = {
  ADVERTENCIA: "⚠️ Advertência", ZERAR_ADVERTENCIAS: "Advertências zeradas", SUSPENSAO: "⏸️ Suspensão", BANIMENTO: "⛔ Banimento", REATIVACAO: "✅ Reativação", EXCLUSAO: "🗑️ Exclusão", PRO_CORTESIA: "⭐ Pro de cortesia",
};
const Reason = ({ placeholder = "Motivo (vai no aviso para a pessoa)" }: { placeholder?: string }) => (
  <textarea name="reason" required minLength={5} rows={2} className="input" placeholder={placeholder} />
);

export default async function AccountAdmin({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("ADMIN");
  const { id } = await params;
  const data = await accountDetail(id);
  if (!data) notFound();
  const { u, stats, flagged, history, recentDeals, blockers } = data;
  const blocked = isBlocked(u);
  const display = u.brand?.companyName ?? u.agency?.agencyName ?? u.name;
  const publicUrl = u.influencer ? `/influenciadores/${u.id}` : u.brand ? `/marcas/${u.id}` : u.agency ? `/agencias/${u.id}` : null;
  const h = { userId: u.id };
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <Link href="/admin/usuarios" className="text-sm font-semibold text-brand-deep">← Todas as contas</Link>
      <section className="panel flex flex-wrap items-center gap-4 p-5">
        <Avatar name={display} src={u.avatarUrl} size={64} />
        <div className="min-w-0 flex-1 basis-60">
          <PageTitle title={display} sub={`${u.name} · ${u.email}${u.phone ? ` · ${u.phone}` : ""}`} />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge u={u} />
            <span className={`badge ${u.strikes >= MAX_STRIKES ? "bg-danger-soft text-danger" : u.strikes ? "bg-amber-100 text-amber-800" : "bg-bg"}`}>{u.strikes}/{MAX_STRIKES} advertências</span>
            {u.chatBlockedUntil && u.chatBlockedUntil > new Date() && <span className="badge bg-danger-soft text-danger">chat bloqueado até {dateBR(u.chatBlockedUntil, true)}</span>}
            <span className="text-mute">cadastro em {dateBR(u.createdAt)} · {u.city}/{u.state}</span>
          </div>
          {u.statusReason && blocked && <p className="mt-2 text-sm text-ink-soft">Motivo atual: <b>{u.statusReason}</b></p>}
          {u.birthDate && isMinor(u) && (
            <p className="mt-2 rounded-xl bg-violet-soft p-2 text-sm">🛡️ Menor de idade ({ageFrom(u.birthDate)} anos) · responsável: <b>{u.guardianName}</b> ({u.guardianRelation}), {u.guardianEmail} ·{" "}
              {u.guardianConsentAt ? <>autorizou em {dateBR(u.guardianConsentAt, true)}</> : <b className="text-alert">ainda não autorizou</b>}</p>
          )}
        </div>
        {publicUrl && <Link href={publicUrl} className="btn btn-ghost btn-sm">Ver perfil público</Link>}
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Parcerias", stats.total], ["Em andamento", stats.active], ["Concluídas", stats.done], ["Canceladas", stats.canceled], ["Com disputa", stats.disputes]].map(([l, v]) => (
          <div key={l} className="panel p-3"><dt className="text-xs text-mute">{l}</dt><dd className="display text-xl font-extrabold">{v}</dd></div>
        ))}
      </dl>
      <p className="text-sm text-ink-soft">Plano: <b>{planName(u)}</b>{isPro(u) && <> até {dateBR(u.planUntil)}{u.planAutoRenew ? " (renova sozinho)" : ""}</>} · Saldo na carteira: <b>{brl(u.balance)}</b>{data.pendingPayouts > 0 && <> · {data.pendingPayouts} saque(s) em processamento</>}</p>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <section className="panel p-5">
            <h2 className="font-extrabold">Mensagens bloqueadas pelo anti-desvio</h2>
            {flagged.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {flagged.map((m) => (
                  <li key={m.id} className="py-2">
                    <p className="text-mute">{dateBR(m.createdAt, true)} · {m.reason ?? "contato externo"} · <Link className="underline" href={`/parcerias/${m.dealId}`}>ver parceria</Link></p>
                    <p className="[overflow-wrap:anywhere]">{m.content}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-mute">Nenhuma.</p>}
          </section>
          <section className="panel p-5">
            <h2 className="font-extrabold">Parcerias recentes</h2>
            {recentDeals.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {recentDeals.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                    <Link href={`/parcerias/${d.id}`} className="min-w-0 flex-1 truncate font-semibold underline">{d.title}</Link>
                    <StatusPill status={d.status} /><b>{brl(d.amount)}</b>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-mute">Nenhuma.</p>}
          </section>
          <section className="panel p-5">
            <h2 className="font-extrabold">Histórico de moderação</h2>
            {history.length ? (
              <ol className="mt-2 flex flex-col gap-2 text-sm">
                {history.map(({ a, admin }) => (
                  <li key={a.id} className="rounded-xl bg-bg p-3">
                    <p><b>{ACTION[a.action] ?? a.action}</b>{a.until && <> até {dateBR(a.until)}</>} · <span className="text-mute">{dateBR(a.createdAt, true)} por {admin}</span></p>
                    <p className="text-ink-soft">{a.reason}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-2 text-sm text-mute">Nenhuma ação da equipe ainda.</p>}
          </section>
        </div>

        {/* ações, na ordem da escada */}
        <aside className="flex flex-col gap-3">
          {u.role === "ADMIN" ? <p className="panel p-4 text-sm text-mute">Contas de administrador não são moderadas por aqui.</p> : (
            <>
              {blocked ? (
                <ActionForm action={reactivateUserAction} hidden={h} className="panel flex flex-col gap-2 p-4">
                  <h3 className="font-bold">Reativar conta</h3>
                  <Reason placeholder="Por que está reativando?" />
                  <SubmitButton className="btn" pending="Reativando…">Reativar</SubmitButton>
                </ActionForm>
              ) : (
                <>
                  <ActionForm action={warnUserAction} hidden={h} className="panel flex flex-col gap-2 p-4">
                    <h3 className="font-bold">1. Advertir</h3>
                    <p className="text-xs text-mute">Avisa a pessoa por e-mail. Na {MAX_STRIKES}ª, o chat fica bloqueado por um tempo.</p>
                    <Reason />
                    <SubmitButton className="btn btn-ghost" pending="Enviando…">Registrar advertência</SubmitButton>
                  </ActionForm>
                  <ActionForm action={suspendUserAction} hidden={h} className="panel flex flex-col gap-2 p-4">
                    <h3 className="font-bold">2. Suspender</h3>
                    <p className="text-xs text-mute">Não entra e some das buscas até a data. Volta sozinha no fim.</p>
                    <select name="days" className="input" defaultValue="7" aria-label="Por quantos dias">
                      {[1, 3, 7, 15, 30, 90].map((d) => <option key={d} value={d}>{d} dia{d > 1 ? "s" : ""}</option>)}
                    </select>
                    <Reason />
                    <SubmitButton className="btn bg-amber-500 text-white" pending="Suspendendo…">Suspender</SubmitButton>
                  </ActionForm>
                  <ActionForm action={banUserAction} hidden={h} className="panel flex flex-col gap-2 border-2 border-danger/20 p-4">
                    <h3 className="font-bold text-danger">3. Banir</h3>
                    <p className="text-xs text-mute">Encerra a conta: fecha campanhas, serviços e collabs. Pode ser revertido com &quot;Reativar&quot;.</p>
                    <Reason />
                    <input name="confirm" className="input" placeholder="Digite BANIR" autoComplete="off" required />
                    <SubmitButton className="btn bg-danger text-white" pending="Banindo…">Banir conta</SubmitButton>
                  </ActionForm>
                </>
              )}
              {(u.role === "INFLUENCER" || u.role === "BRAND") && (
                <ActionForm action={grantProAction} hidden={{ userId: u.id }} className="panel flex flex-col gap-2 p-4">
                  <h3 className="font-bold">⭐ Pro de cortesia</h3>
                  <p className="text-xs text-mute">Para parceiros, demo para investidor ou compensação. Não cobra e não renova sozinho.</p>
                  <select name="days" className="input" defaultValue="30" aria-label="Por quantos dias">
                    {[7, 30, 90, 365].map((d) => <option key={d} value={d}>{d} dias</option>)}
                  </select>
                  <input name="reason" className="input" placeholder="Motivo (fica no histórico)" required minLength={5} />
                  <SubmitButton className="btn btn-ghost" pending="Liberando…">Dar Pro</SubmitButton>
                </ActionForm>
              )}
              {u.strikes > 0 && (
                <ActionForm action={clearWarningsAction} hidden={h} className="panel flex flex-col gap-2 p-4">
                  <h3 className="font-bold">Zerar advertências</h3>
                  <Reason placeholder="Por quê? (ex.: advertência indevida)" />
                  <SubmitButton className="btn btn-ghost btn-sm" pending="Zerando…">Zerar</SubmitButton>
                </ActionForm>
              )}
              <ActionForm action={adminDeleteUserAction} hidden={h} className="panel flex flex-col gap-2 p-4">
                <h3 className="font-bold">Excluir conta (LGPD)</h3>
                <p className="text-xs text-mute">Apaga os dados pessoais de vez. Use quando a pessoa pedir a exclusão por e-mail.</p>
                {blockers.length ? <ul className="text-xs text-alert">{blockers.map((b) => <li key={b}>• {b}</li>)}</ul> : (
                  <>
                    <Reason placeholder="Ex.: pedido da pessoa por e-mail em 17/10" />
                    <input name="confirm" className="input" placeholder="Digite EXCLUIR" autoComplete="off" required />
                    <SubmitButton className="btn btn-ghost btn-sm text-danger" pending="Excluindo…">Excluir para sempre</SubmitButton>
                  </>
                )}
              </ActionForm>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
