// 🔗 Afiliados: a marca abre o programa e paga as comissões; o criador pega o próprio cupom e divulga.
import { requireUser } from "@/lib/auth";
import { brandAffiliates, creatorAffiliate, listPrograms, programOf, AFF_LIMITS } from "@/lib/affiliates";
import { PageTitle, Avatar } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ProgramCard, SeedBadge } from "@/components/seed";
import { couponUseAction, joinAffiliateAction, payCommissionsAction, saveAffiliateProgramAction } from "@/app/actions";
import { FEE_PERCENT, brl } from "@/lib/constants";
import { suggestCode } from "@/lib/coupons";

export const metadata = { title: "Afiliados" };

export default async function Afiliados() {
  const me = await requireUser();
  if (me.brand) {
    const [prog, affs] = await Promise.all([programOf(me.id), brandAffiliates(me.id)]);
    const pending = affs.reduce((a, r) => a + r.pending, 0);
    const revenue = affs.reduce((a, r) => a + r.revenue, 0);
    return (
      <div className="flex flex-col gap-5">
        <PageTitle title="🔗 Programa de afiliados" sub="Cada criador divulga o próprio cupom. Você registra as vendas (no balcão ou pela API da loja) e só paga comissão sobre o que vendeu." />
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="aff-kpis">
          {[["Afiliados", String(affs.length)], ["Vendido com cupons", brl(revenue)], ["Comissões a pagar", brl(pending)]].map(([l, v]) => (
            <div key={l} className="panel min-w-0 p-4"><p className="text-xs font-semibold text-mute">{l}</p><p className="display truncate text-2xl font-extrabold">{v}</p></div>
          ))}
        </section>
        <ActionForm action={saveAffiliateProgramAction} className="panel grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
          <h2 className="display text-lg font-bold sm:col-span-2">{prog ? "Seu programa" : "Abrir programa de afiliados"}</h2>
          <label className="field"><span>O cliente ganha</span><input name="benefit" className="input" required defaultValue={prog?.benefit ?? "10% de desconto"} maxLength={80} /></label>
          <label className="field"><span>Comissão do criador (% da venda)</span><input name="commissionPercent" className="input" inputMode="numeric" required defaultValue={prog?.commissionPercent ?? 8} min={AFF_LIMITS.minPct} max={AFF_LIMITS.maxPct} /></label>
          <label className="field sm:col-span-2"><span>Regras e dicas para os criadores (opcional)</span><textarea name="description" className="input" defaultValue={prog?.description ?? ""} placeholder="Ex.: vale no site e na loja física; não vale com outras promoções." /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={prog?.active ?? true} className="size-5" /> Aceitando novos afiliados</label>
          <SubmitButton className="btn" pending="Salvando…">{prog ? "Salvar" : "Abrir programa"}</SubmitButton>
          <p className="text-xs text-mute sm:col-span-2">A Influ fica com {FEE_PERCENT}% de cada comissão paga. As comissões saem da sua carteira quando você clica em “Pagar comissões”.</p>
        </ActionForm>
        <section className="panel p-5" data-testid="aff-list">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="display text-lg font-bold">Afiliados</h2>
            {pending > 0 && <ActionForm action={payCommissionsAction}><SubmitButton className="btn btn-vivid btn-sm" pending="Pagando…">Pagar comissões ({brl(pending)})</SubmitButton></ActionForm>}
          </div>
          {!affs.length && <p className="mt-2 text-sm text-mute">{prog ? "Ainda ninguém pegou cupom. O programa aparece para os criadores em Afiliados e no Início dos Sementes 🌱." : "Abra o programa para os criadores começarem a divulgar."}</p>}
          <ul className="mt-3 flex flex-col gap-3">
            {affs.map((r) => (
              <li key={r.c.id} className="rounded-xl bg-bg p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={r.name} size={36} src={r.avatarUrl} />
                  <span className="min-w-0 flex-1"><b className="block truncate">{r.name} {r.seed && <SeedBadge />}</b><span className="text-xs text-mute">cupom <b>{r.c.code}</b> · {r.sales} venda(s) · {brl(r.revenue)} · a pagar {brl(r.pending)}</span></span>
                </div>
                <ActionForm action={couponUseAction} hidden={{ couponId: r.c.id }} className="mt-2 grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[8rem_1fr_auto]">
                  <input name="amount" className="input" inputMode="decimal" placeholder="Valor R$" required aria-label={`Valor da venda com ${r.c.code}`} />
                  <input name="note" className="input col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" placeholder="Pedido ou observação (opcional)" />
                  <SubmitButton className="btn btn-ghost btn-sm" pending="…">Registrar venda</SubmitButton>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }
  // criador
  const [programs, mine] = await Promise.all([listPrograms(60), me.influencer ? creatorAffiliate(me.id) : Promise.resolve([])]);
  const joined = new Set(mine.map((m) => m.c.affiliateProgramId));
  const pending = mine.reduce((a, r) => a + r.pending, 0), paid = mine.reduce((a, r) => a + r.paid, 0);
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="🔗 Cupom de afiliado" sub="Pegue o seu cupom numa marca, divulgue onde quiser e ganhe uma comissão a cada venda. Vale para todos os níveis, inclusive o 🌱 Semente." />
      {mine.length > 0 && (
        <section className="panel p-5" data-testid="my-coupons">
          <h2 className="display text-lg font-bold">Meus cupons</h2>
          <p className="text-sm text-mute">A receber: <b className="text-jade">{brl(pending)}</b> · já recebido: {brl(paid)} (cai na sua carteira quando a marca paga).</p>
          <ul className="mt-3 flex flex-col gap-2">
            {mine.map((r) => (
              <li key={r.c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bg p-3">
                <span className="min-w-0"><b className="block">{r.company} · <span className="rounded-md bg-white px-1.5 font-mono ring-1 ring-line">{r.c.code}</span></b><span className="text-xs text-mute">cliente ganha {r.c.benefit} · você ganha {r.pct}% · {r.sales} venda(s) · {brl(r.revenue)}</span></span>
                <span className="text-sm font-bold text-jade">{brl(r.pending)} a receber</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="display mb-3 text-lg font-bold">Marcas com programa aberto</h2>
        {!programs.length && <p className="panel p-5 text-sm text-mute">Nenhuma marca abriu programa ainda. Volte em breve!</p>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {programs.map((r) => (
            <ProgramCard key={r.p.id} p={{ id: r.p.id, company: r.company, avatarUrl: r.avatarUrl, segment: r.segment, benefit: r.p.benefit, pct: r.p.commissionPercent, affiliates: r.affiliates, brandId: r.brandId }}>
              {r.p.description && <p className="text-xs text-ink-soft">{r.p.description}</p>}
              {me.influencer && (joined.has(r.p.id)
                ? <p className="mt-auto text-sm font-semibold text-jade">✓ Você já divulga</p>
                : <ActionForm action={joinAffiliateAction} hidden={{ programId: r.p.id }} className="mt-auto flex gap-2">
                    <input name="code" className="input min-w-0 flex-1 uppercase" defaultValue={suggestCode(me.name)} maxLength={15} aria-label="Seu código" />
                    <SubmitButton className="btn btn-sm" pending="…">Pegar cupom</SubmitButton>
                  </ActionForm>)}
            </ProgramCard>
          ))}
        </div>
      </section>
    </div>
  );
}
