// DIAGNÓSTICO DOS PAGAMENTOS (Asaas): mostra o que está configurado, testa a chave
// e lista os últimos avisos recebidos. Serve para descobrir rapidinho por que algo não funciona.
import Link from "next/link";
import { desc, ilike } from "drizzle-orm";
import { db, payments, payouts, providerEvents, errorLog } from "@/db";
import { requireUser } from "@/lib/auth";
import { asaas, asaasEnabled, asaasSandbox } from "@/lib/asaas";
import { appUrl } from "@/lib/email";
import { brl } from "@/lib/constants";
import { PageTitle } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

export const metadata = { title: "Pagamentos · diagnóstico" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function Row({ ok, label, children }: { ok: boolean | null; label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3">
      <span aria-hidden className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-sm font-bold text-white ${ok === null ? "bg-mute" : ok ? "bg-jade" : "bg-danger"}`}>{ok === null ? "–" : ok ? "✓" : "✕"}</span>
      <div className="min-w-0 flex-1"><p className="font-bold">{label}</p><div className="text-sm text-ink-soft">{children}</div></div>
    </li>
  );
}

export default async function PaymentsDiagnostics() {
  await requireUser("ADMIN");
  const key = process.env.ASAAS_API_KEY ?? "";
  const token = process.env.ASAAS_WEBHOOK_TOKEN ?? "";
  const keyKind = key.startsWith("$aact_hmlg_") ? "sandbox" : key.startsWith("$aact_prod_") ? "produção" : key ? "formato desconhecido" : "";
  const envOk = !key || (keyKind === "sandbox") === asaasSandbox();
  let conn: { ok: boolean; msg: string } | null = null;
  if (asaasEnabled()) {
    conn = await asaas.balance().then((b) => ({ ok: true, msg: `Conectou! Saldo da conta: ${brl(Math.round(b.balance * 100))}` }))
      .catch((e: Error) => ({ ok: false, msg: e.message }));
  }
  const hookUrl = `${appUrl()}/api/webhooks/asaas`;
  const [events, charges, outs, refused] = await Promise.all([
    db.select().from(providerEvents).orderBy(desc(providerEvents.createdAt)).limit(10),
    db.select().from(payments).orderBy(desc(payments.createdAt)).limit(10),
    db.select().from(payouts).orderBy(desc(payouts.createdAt)).limit(5),
    db.select().from(errorLog).where(ilike(errorLog.message, "%webhook Asaas%")).orderBy(desc(errorLog.createdAt)).limit(5),
  ]);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageTitle title="Pagamentos · diagnóstico" sub="Confira aqui, de cima para baixo, onde a integração com o Asaas está parando."
        action={<Link href="/admin" className="btn btn-ghost btn-sm">← Painel</Link>} />

      <section className="panel px-5">
        <ol className="divide-y divide-line">
          <Row ok={!!key} label="1. Chave de API (ASAAS_API_KEY)">
            {key ? <>Configurada · chave de <b>{keyKind}</b> ({key.slice(0, 14)}…)</> : <>Não configurada. Crie a variável na Vercel e faça Redeploy.</>}
          </Row>
          <Row ok={key ? envOk : null} label="2. Ambiente (ASAAS_ENV)">
            Usando <b>{asaasSandbox() ? "sandbox" : "produção"}</b>.{!envOk && " A chave é de outro ambiente: ajuste ASAAS_ENV (sandbox ↔ production)."}
          </Row>
          <Row ok={conn ? conn.ok : null} label="3. Conexão com o Asaas">
            {conn ? conn.msg : "Aguardando a chave."}
            {conn && !conn.ok && <span className="block">Se disser chave inválida: confira se copiou a chave inteira (começa com $aact_) e se o ambiente bate.</span>}
          </Row>
          <Row ok={!!token} label="4. Senha dos avisos (ASAAS_WEBHOOK_TOKEN)">
            {token ? <>Configurada ({token.length} caracteres). No Asaas, o campo &quot;Token de autenticação&quot; tem que ser <b>exatamente igual</b>.</> : "Não configurada. Sem ela, todo aviso do Asaas é recusado."}
          </Row>
          <Row ok={events.length > 0 ? true : null} label="5. Avisos recebidos do Asaas">
            {events.length ? <>Último: <b>{events[0].event}</b> em {when(events[0].createdAt)}</> : "Nenhum aviso recebido ainda. Faça um pagamento de teste (passo a passo abaixo)."}
          </Row>
        </ol>
      </section>

      <section className="panel p-5">
        <h2 className="font-extrabold">Endereço para colar no Asaas (Integrações → Webhooks → URL)</h2>
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-bg p-2"><code className="min-w-0 flex-1 truncate text-sm">{hookUrl}</code><CopyButton text={hookUrl} /></div>
        <p className="mt-2 text-xs text-mute">Se o endereço acima não for o do seu site, configure a variável APP_URL na Vercel (ex.: https://influapp.com.br).</p>
      </section>

      {refused.length > 0 && (
        <section className="rounded-[20px] bg-alert-soft p-5 text-alert">
          <h2 className="font-extrabold">Avisos recusados</h2>
          <ul className="mt-2 text-sm">{refused.map((r) => <li key={r.id}>{when(r.createdAt)} · {r.message}</li>)}</ul>
        </section>
      )}

      <section className="panel p-5">
        <h2 className="font-extrabold">Como testar (sandbox, sem dinheiro real)</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>Saia e entre como <b>marca@influ.app</b> (botão "Marca" da demonstração) → Parcerias → parceria <b>Sábado do café colonial</b>.</li>
          <li>Informe um CNPJ válido e clique em <b>Pagar … com Pix, boleto ou cartão</b>. Deve aparecer &quot;Aguardando pagamento&quot;.</li>
          <li>Em <b>sandbox.asaas.com → Cobranças</b>, abra a cobrança &quot;Influ · depósito protegido&quot; e use <b>Confirmar recebimento</b> (receber em dinheiro).</li>
          <li>Volte à parceria: em alguns segundos ela vira <b>Em produção</b>. Aqui, o item 5 fica verde.</li>
        </ol>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-extrabold">Últimas cobranças</h2>
        {charges.length ? (
          <ul className="panel divide-y divide-line text-sm">
            {charges.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2"><code>{c.providerId}</code><span>{c.kind}</span><b>{brl(c.value)}</b><span className="ml-auto badge bg-bg">{c.status}</span><span className="text-mute">{when(c.createdAt)}</span></li>)}
          </ul>
        ) : <p className="text-sm text-mute">Nenhuma cobrança criada ainda.</p>}
        {outs.length > 0 && (
          <>
            <h2 className="mb-2 mt-5 text-lg font-extrabold">Últimos saques</h2>
            <ul className="panel divide-y divide-line text-sm">
              {outs.map((o) => <li key={o.id} className="flex flex-wrap items-center gap-x-3 px-4 py-2"><code>{o.providerId ?? "—"}</code><b>{brl(o.value)}</b><span className="ml-auto badge bg-bg">{o.status}</span>{o.failReason && <span className="text-alert">{o.failReason}</span>}</li>)}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
