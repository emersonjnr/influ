import Link from "next/link";
import { desc, eq, or, sum } from "drizzle-orm";
import { db, transactions, deals } from "@/db";
import { requireUser } from "@/lib/auth";
import { brl, dateBR } from "@/lib/constants";
import { PageTitle } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { topUpAction, withdrawAction, buyCreditsAction } from "@/app/actions";
import { quotaStatus, CREDIT_PACK } from "@/lib/quota";
import { QuotaMeter } from "@/components/quota-meter";

export const metadata = { title: "Carteira" };

const TX_LABEL: Record<string, string> = {
  RECARGA: "Recarga Pix", DESTAQUE: "Destaque", CREDITOS: "Candidaturas extras", TAXA_PERMUTA: "Taxa de permuta", RETENCAO: "Pagamento retido", LIBERACAO: "Recebimento", TAXA: "Comissão", ESTORNO: "Estorno", SAQUE: "Saque",
};

export default async function Carteira() {
  const me = await requireUser();
  const txs = await db.query.transactions.findMany({ where: eq(transactions.userId, me.id), orderBy: desc(transactions.createdAt), limit: 50 });
  const [held] = await db.select({ v: sum(deals.escrowAmount) }).from(deals).where(or(eq(deals.brandId, me.id), eq(deals.influencerId, me.id)));
  const isBrand = me.role === "BRAND";
  const quota = await quotaStatus(me);
  return (
    <div>
      <PageTitle title="Carteira" sub="Pagamentos simulados para demonstração. Em produção, Pix e saques passam por um provedor de pagamentos regulado." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.3fr_1fr]">
        <section className="rounded-[24px] bg-ink p-6 text-white">
          <p className="text-white/70">Saldo disponível</p>
          <p className="display mt-1 text-[2.8rem] font-extrabold">{brl(me.balance)}</p>
          <p className="mt-3 text-white/70">{isBrand ? "Retido em parcerias ativas" : "Garantido em parcerias ativas"}: <b className="text-white">{brl(Number(held?.v ?? 0))}</b></p>
        </section>
        <section className="panel flex flex-col gap-5 p-5">
          {me.role === "AGENCY" ? (
            <p className="text-sm text-ink-soft"><b className="block text-base text-ink">Repasses da agência</b>Quando uma parceria do seu time é concluída, a parte combinada com o influenciador cai aqui automaticamente.</p>
          ) : (
          <ActionForm action={topUpAction} className="flex flex-col gap-3">
            <h2 className="display text-lg font-bold">Adicionar saldo via Pix</h2>
            <p className="-mt-2 text-sm text-mute">{isBrand ? "Para depositar nas parcerias e comprar destaque." : "Para comprar destaque do seu perfil."}</p>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="topup">Valor (R$)</label>
              <input id="topup" name="amount" className="input" inputMode="decimal" defaultValue={isBrand ? "1000" : "100"} required />
              <SubmitButton className="btn btn-money" pending="Gerando Pix…">Pagar (simulado)</SubmitButton>
            </div>
          </ActionForm>
          )}
          {me.balance > 0 && (
            <ActionForm action={withdrawAction} className="flex flex-col gap-3 border-t border-line pt-4">
              <h2 className="display text-lg font-bold">Sacar para sua conta</h2>
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="withdraw">Valor (R$)</label>
                <input id="withdraw" name="amount" className="input" inputMode="decimal" defaultValue={(me.balance / 100).toFixed(0)} required />
                <SubmitButton className="btn btn-ghost" pending="Solicitando…">Sacar via Pix</SubmitButton>
              </div>
            </ActionForm>
          )}
        </section>
      </div>
      {!quota.unlimited && (
        <section id="creditos" className="panel mt-4 grid scroll-mt-24 grid-cols-1 items-center gap-4 p-5 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="display text-lg font-bold">{isBrand ? "Propostas extras" : "Candidaturas extras"}</h2>
            <p className="mb-3 text-sm text-mute">
              {isBrand ? `Você pode enviar ${quota.limit} propostas novas por dia.` : `Você pode se candidatar a ${quota.limit} parcerias novas por dia.`} Assim as
              mensagens chegam com mais qualidade para todo mundo. Conversar em parcerias abertas e repetir parcerias não contam.
            </p>
            <QuotaMeter q={quota} role={me.role} compact />
          </div>
          <ActionForm action={buyCreditsAction} className="flex flex-col items-stretch gap-2 md:w-56">
            <p className="text-center"><span className="display text-3xl font-extrabold text-violet">+{CREDIT_PACK.size}</span> <span className="text-sm text-mute">por {brl(CREDIT_PACK.price)}</span></p>
            <SubmitButton className="btn btn-vivid" pending="Comprando…">Comprar pacote</SubmitButton>
            <p className="text-center text-xs text-mute">Sai do saldo · não expira</p>
          </ActionForm>
        </section>
      )}
      <h2 className="mb-3 mt-8 text-xl font-bold">Extrato</h2>
      {txs.length ? (
        <ul className="panel divide-y divide-line">
          {txs.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{TX_LABEL[t.type]}</p>
                <p className="truncate text-sm text-mute">
                  {t.dealId ? <Link href={`/parcerias/${t.dealId}`} className="underline">{t.description}</Link> : t.description} · {dateBR(t.createdAt, true)}
                </p>
              </div>
              <b className={t.amount >= 0 ? "text-jade" : "text-ink"}>{t.amount >= 0 ? "+" : "−"} {brl(Math.abs(t.amount))}</b>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel p-5 text-sm text-ink-soft">
          <p className="font-bold text-ink">Sem movimentações ainda</p>
          <p className="mt-1">{isBrand
            ? "Quando você depositar o valor de uma parceria, ele aparece aqui como \"retido\" até você aprovar a entrega."
            : me.role === "AGENCY"
              ? "A parte da agência cai aqui sozinha quando uma parceria do seu time é concluída."
              : "Quando uma marca aprovar sua entrega, o pagamento cai aqui e você pode sacar."}</p>
          <Link href={isBrand ? "/explorar" : me.role === "AGENCY" ? "/agencia" : "/explorar?tab=campanhas"} className="btn btn-sm mt-3">{isBrand ? "Encontrar criadores" : me.role === "AGENCY" ? "Ver meu time" : "Ver campanhas"}</Link>
        </div>
      )}
    </div>
  );
}
