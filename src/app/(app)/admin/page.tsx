import Link from "next/link";
import { desc, eq, gt, sql } from "drizzle-orm";
import { db, deals, messages, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { STATUS_INFO, TIERS, TIER_INFO, brl } from "@/lib/constants";
import { Medal, PageTitle, StatusPill } from "@/components/ui";
import { marketplaceAnalytics } from "@/lib/analytics";
import { ColumnChart, DataTable, HBars, Legend } from "@/components/charts";
import { compact } from "@/lib/constants";
import { legalIncomplete } from "@/lib/legal";
import { planMetrics } from "@/lib/subscription";
import { hypeWeekTotal } from "@/lib/hype";
import type { DealStatus, Tier } from "@/db/schema";

export const metadata = { title: "Admin" };

export default async function Admin() {
  await requireUser("ADMIN");
  const q = <T,>(s: ReturnType<typeof sql>) => db.execute(s).then((r) => r.rows as T[]);

  const [a, pm, hy] = await Promise.all([marketplaceAnalytics(), planMetrics(), hypeWeekTotal()]);
  const [m] = await q<{ gmv: number; revenue: number; boostRevenue: number; creditRevenue: number; subRevenue: number; activeBoosts: number; held: number; users: number; flagged: number }>(sql`
    select
      (select coalesce(sum(amount),0)::int from deals where paid_at is not null) as gmv,
      (select coalesce(sum(amount),0)::int from transactions where type = 'TAXA') as revenue,
      (select coalesce(-sum(amount),0)::int from transactions where type = 'DESTAQUE') as "boostRevenue",
      (select coalesce(-sum(amount),0)::int from transactions where type = 'CREDITOS') as "creditRevenue",
      (select coalesce(-sum(amount),0)::int from transactions where type = 'ASSINATURA') as "subRevenue",
      (select count(*)::int from boosts where starts_at <= now() and ends_at > now()) as "activeBoosts",
      (select coalesce(sum(escrow_amount),0)::int from deals) as held,
      (select count(*)::int from users where role <> 'ADMIN') as users,
      (select count(*)::int from messages where flagged) as flagged`);
  // de onde vêm os cadastros (?origem=panfleto no QR, indicação, direto)
  const origins = await q<{ origem: string; role: string; n: number; deals: number }>(sql`
    select coalesce(u.signup_source, 'direto') as origem, u.role::text as role, count(*)::int as n,
      count(*) filter (where exists (select 1 from deals d where (d.brand_id = u.id or d.influencer_id = u.id) and d.paid_at is not null))::int as deals
    from users u where u.role <> 'ADMIN' group by 1, 2 order by 3 desc`);
  const byStatus = await q<{ status: DealStatus; n: number }>(sql`select status, count(*)::int as n from deals group by status`);
  const infTiers = await q<{ tier: Tier; n: number }>(sql`select tier, count(*)::int as n from influencer_profiles group by tier`);
  const brandTiers = await q<{ tier: Tier; n: number }>(sql`select tier, count(*)::int as n from brand_profiles group by tier`);
  const disputes = await db.query.deals.findMany({ where: eq(deals.status, "DISPUTA"), with: { brand: { with: { brand: true } }, influencer: true } });
  const recent = await db.query.deals.findMany({ orderBy: desc(deals.updatedAt), limit: 8, with: { brand: { with: { brand: true } }, influencer: true } });
  const offenders = await db.query.users.findMany({
    where: gt(users.strikes, 0), orderBy: desc(users.strikes), limit: 10, with: { brand: true },
  });
  const flaggedMsgs = await db.query.messages.findMany({ where: eq(messages.flagged, true), orderBy: desc(messages.createdAt), limit: 6, with: { sender: true } });

  const count = (rows: { tier: Tier; n: number }[], t: Tier) => rows.find((r) => r.tier === t)?.n ?? 0;
  const maxTier = Math.max(1, ...TIERS.flatMap((t) => [count(infTiers, t), count(brandTiers, t)]));
  const totalDeals = byStatus.reduce((s, r) => s + r.n, 0);

  return (
    <div className="flex flex-col gap-8">
      <PageTitle title="Painel da plataforma" sub="Os números que um investidor pergunta: volume transacionado, receita, dinheiro sob custódia e saúde do marketplace."
        action={<div className="flex flex-wrap gap-2"><Link href="/admin/emails" className="btn btn-ghost btn-sm">✉️ Mensagens enviadas</Link><Link href="/admin/erros" className="btn btn-ghost btn-sm">🛠️ Erros</Link><Link href="/admin/pagamentos" className="btn btn-ghost btn-sm">💳 Pagamentos</Link></div>} />
      {legalIncomplete() && (
        <p className="rounded-xl bg-alert-soft p-3 text-sm text-alert">Os Termos e a Política de Privacidade ainda mostram <b>[A PREENCHER]</b> no nome/CNPJ/endereço da empresa. Preencha as variáveis <code>LEGAL_*</code> no Vercel quando abrir o CNPJ (veja DEPLOY.md).</p>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Receita total" value={brl(m.revenue + m.boostRevenue + m.creditRevenue + m.subRevenue)} money />
        <Kpi label="Receita de comissões (10%)" value={brl(m.revenue)} money />
        <Kpi label={`Receita de destaques (${m.activeBoosts} ativos)`} value={brl(m.boostRevenue)} money />
        <Kpi label="Volume transacionado (GMV)" value={brl(m.gmv)} />
        <Kpi label="Retido em escrow" value={brl(m.held)} money />
        <Kpi label="Usuários" value={String(m.users)} />
        <Kpi label="Pacotes de candidaturas vendidos" value={brl(m.creditRevenue)} money />
        <Kpi label="Mensagens bloqueadas p/ desvio" value={String(m.flagged)} />
      </dl>

      <section className="panel p-5" data-testid="origins">
        <h2 className="text-xl font-bold">De onde vêm os cadastros</h2>
        <p className="mt-1 text-sm text-mute">Use links com <code>?origem=</code> (ex.: o QR do panfleto aponta para <code>/?origem=panfleto</code>). &quot;Com parceria paga&quot; mostra quem já fechou negócio.</p>
        {origins.length === 0 ? <p className="mt-3 text-sm text-mute">Nenhum cadastro ainda.</p> : (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-mute"><th className="py-1">Origem</th><th>Tipo</th><th className="text-right">Cadastros</th><th className="text-right">Com parceria paga</th></tr></thead>
            <tbody>
              {origins.map((o) => (
                <tr key={o.origem + o.role} className="border-t border-line">
                  <td className="py-1.5 font-semibold">{o.origem}</td>
                  <td>{({ BRAND: "Marca", INFLUENCER: "Criador", AGENCY: "Agência" } as Record<string, string>)[o.role] ?? o.role}</td>
                  <td className="text-right">{o.n}</td><td className="text-right">{o.deals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-bold">Assinaturas (receita recorrente)</h2>
          <Link href="/planos" className="text-sm font-semibold text-brand-deep underline">Ver tabela de planos</Link>
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Receita recorrente mensal (MRR)" value={brl(pm.mrr)} money />
          <Kpi label="Criadores Pro" value={`${pm.pro_influencers} de ${pm.influencers}`} />
          <Kpi label="Marcas Pro" value={`${pm.pro_brands} de ${pm.brands}`} />
          <Kpi label="Conversão Grátis → Pro" value={`${(pm.conversion * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} />
        </dl>
        <p className="mt-2 text-sm text-mute">🔥 Comunidade: <b>{hy.n}</b> hypes nos últimos 7 dias, dados por <b>{hy.givers}</b> contas (engajamento gratuito, separado do destaque pago).</p>
      </section>

      {/* ===== analytics: crescimento, receita e saúde do marketplace ===== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="display text-lg font-bold">Receita por mês</h2>
              <p className="text-sm text-mute">As quatro fontes de receita da Influ, empilhadas.</p>
            </div>
            <Legend series={REV} />
          </div>
          <div className="mt-6"><ColumnChart rows={a.revenue} series={REV} fmt={brlShort} /></div>
          <DataTable rows={a.revenue} series={REV} fmt={brl} />
        </section>
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Volume transacionado (GMV) por mês</h2>
          <p className="text-sm text-mute">Dinheiro que passou pelo pagamento protegido.</p>
          <div className="mt-6"><ColumnChart rows={a.revenue} series={GMV} fmt={brlShort} /></div>
          <DataTable rows={a.revenue} series={GMV} fmt={brl} />
        </section>
        <section className="panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="display text-lg font-bold">Novos cadastros por mês</h2>
              <p className="text-sm text-mute">Os dois lados do marketplace crescendo juntos.</p>
            </div>
            <Legend series={SIGN} />
          </div>
          <div className="mt-6"><ColumnChart rows={a.signups} series={SIGN} fmt={(n) => String(Math.round(n))} stacked={false} /></div>
          <DataTable rows={a.signups} series={SIGN} fmt={(n) => String(n)} />
        </section>
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Conversão das parcerias (6 meses)</h2>
          <p className="text-sm text-mute">De cada proposta enviada, quantas chegam a cada etapa.</p>
          <div className="mt-5">
            <HBars color="#00a3ad" fmt={(n) => n.toLocaleString("pt-BR")} rows={[
              { label: "Propostas e candidaturas", value: a.funnel.proposals },
              { label: "Contrato gerado", value: a.funnel.contracted, note: pctOf(a.funnel.contracted, a.funnel.proposals) },
              { label: "Pagamento retido", value: a.funnel.paid, note: pctOf(a.funnel.paid, a.funnel.proposals) },
              { label: "Concluídas", value: a.funnel.done, note: pctOf(a.funnel.done, a.funnel.proposals) },
            ]} />
          </div>
        </section>
      </div>

      <section>
        <h2 className="mb-3 text-xl font-bold">Saúde do marketplace</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Comissão efetiva sobre o GMV" value={`${a.kpis.takeRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} />
          <Kpi label="Ticket médio por parceria" value={brl(a.kpis.avgTicket)} />
          <Kpi label="Marcas que recontrataram" value={`${pctOf(a.kpis.repeatBrands, a.kpis.activeBrands)} (${a.kpis.repeatBrands} de ${a.kpis.activeBrands})`} />
          <Kpi label="Influenciadores que respondem propostas" value={`${Math.round(a.kpis.responseRate)}%`} />
          <Kpi label="Dias, em média, da proposta à conclusão" value={a.kpis.daysToClose.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} />
          <Kpi label="Campanhas abertas com candidatos (liquidez)" value={pctOf(a.kpis.campaignsWithApplicants, a.kpis.openCampaigns)} />
          <Kpi label={`Agências (${a.kpis.agencies}) · influenciadores gerenciados`} value={`${a.kpis.managed} de ${a.kpis.influencers}`} />
          <Kpi label="Cadastros no último mês" value={String((a.signups.at(-1)?.influencers ?? 0) + (a.signups.at(-1)?.brands ?? 0))} />
        </dl>
      </section>

      <section>
        <h2 className="mb-3 text-xl font-bold">Resultado para as marcas</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label={`Vendas geradas por cupons (${a.kpis.couponUses} vendas)`} value={brl(a.kpis.couponSales)} money />
          <Kpi label={`Alcance comprovado (${a.kpis.withResults} publis com print)`} value={compact(a.kpis.reach)} />
          <Kpi label="Custo médio para alcançar mil pessoas" value={brl(Math.round(a.kpis.cpm))} />
          <Kpi label="Parcerias em permuta ou mistas" value={String(a.kpis.barterDeals)} />
          <Kpi label="Parcerias mensais (embaixador) ativas" value={String(a.kpis.recurring)} />
          <Kpi label="Collabs em grupo abertas" value={String(a.kpis.collabsOpen)} />
          <Kpi label="Cadastros por indicação" value={String(a.kpis.referred)} />
          <Kpi label="Usuários com aviso no WhatsApp" value={String(a.kpis.whatsapp)} />
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Nichos que mais movimentam</h2>
          <p className="mb-4 text-sm text-mute">Volume de parcerias concluídas pelo nicho principal do influenciador.</p>
          <HBars capitalize color="#7c3aed" fmt={brlShort} rows={a.niches.map((n) => ({ label: n.niche, value: n.gmv, note: `${n.deals} parcerias` }))} />
        </section>
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Volume por nível</h2>
          <p className="mb-4 text-sm text-mute">O modelo de níveis funciona do Bronze ao Diamante.</p>
          <HBars color="#f26a13" fmt={brlShort} rows={a.tiers.map((t) => ({ label: TIER_INFO[t.tier as Tier].label, value: t.gmv, note: `${t.deals} parcerias` }))} />
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Oferta e demanda por nível</h2>
          <p className="text-sm text-mute">Influenciadores (barra cheia) e marcas (barra vazada) em cada nível.</p>
          <ul className="mt-4 flex flex-col gap-4">
            {TIERS.map((t) => (
              <li key={t} className={`tierline-${t}`}>
                <div className="mb-1 flex items-center justify-between"><Medal tier={t} /><span className="text-xs text-mute">{TIER_INFO[t].influencer}</span></div>
                <Bar n={count(infTiers, t)} max={maxTier} label="influenciadores" />
                <Bar n={count(brandTiers, t)} max={maxTier} label="marcas" hollow />
              </li>
            ))}
          </ul>
        </section>

        <section className="panel p-5">
          <h2 className="display text-lg font-bold">Funil de parcerias ({totalDeals})</h2>
          <ul className="mt-4 flex flex-col gap-2">
            {(Object.keys(STATUS_INFO) as DealStatus[]).map((s) => {
              const n = byStatus.find((r) => r.status === s)?.n ?? 0;
              return (
                <li key={s} className="flex items-center gap-3">
                  <span className="w-44 shrink-0"><StatusPill status={s} /></span>
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-bg">
                    <span className="block h-full rounded-full bg-plum" style={{ width: `${totalDeals ? (n / totalDeals) * 100 : 0}%` }} />
                  </span>
                  <b className="w-6 text-right text-sm">{n}</b>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="mb-3 text-xl font-bold">Disputas para decidir</h2>
        {disputes.length ? (
          <ul className="panel divide-y divide-line">
            {disputes.map((d) => (
              <li key={d.id}><Link href={`/parcerias/${d.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-bg">
                <span><b>{d.title}</b> <span className="text-sm text-mute">— {d.brand.brand?.companyName} × {d.influencer.name}: “{d.disputeReason}”</span></span>
                <b className="text-jade">{brl(d.escrowAmount)}</b>
              </Link></li>
            ))}
          </ul>
        ) : <p className="panel p-5 text-mute">Nenhuma disputa aberta.</p>}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-xl font-bold">Atividade recente</h2>
          <ul className="panel divide-y divide-line">
            {recent.map((d) => (
              <li key={d.id}><Link href={`/parcerias/${d.id}`} className="flex items-center gap-3 p-3 hover:bg-bg">
                <span className="min-w-0 flex-1 truncate text-sm"><b>{d.title}</b> · {d.brand.brand?.companyName} × {d.influencer.name}</span>
                <StatusPill status={d.status} />
              </Link></li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xl font-bold">Moderação: contatos externos <Link href="/admin/usuarios?advertidas=1" className="text-sm font-semibold text-brand-deep">Ver todas as contas →</Link></h2>
          {offenders.length > 0 && (
            <ul className="panel mb-3 divide-y divide-line">
              {offenders.map((u) => {
                const blocked = u.chatBlockedUntil && u.chatBlockedUntil > new Date();
                return (
                  <li key={u.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                    <span className="min-w-0 flex-1"><b>{u.brand?.companyName ?? u.name}</b> · {u.strikes} advertência{u.strikes > 1 ? "s" : ""}
                      {blocked && <span className="ml-1 text-danger">· chat bloqueado até {u.chatBlockedUntil!.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}</span>}</span>
                    <Link href={`/admin/usuarios/${u.id}`} className="btn btn-ghost btn-sm">Moderar</Link>
                  </li>
                );
              })}
            </ul>
          )}
          {flaggedMsgs.length ? (
            <ul className="panel divide-y divide-line">
              {flaggedMsgs.map((x) => (
                <li key={x.id} className="p-3 text-sm"><Link href={`/parcerias/${x.dealId}`} className="hover:underline">
                  <b>{x.sender?.name}</b> <span className="text-alert">({x.flagReason})</span>
                  <span className="block text-ink-soft">Original: “{(x.hiddenContent ?? x.content).slice(0, 120)}”</span>
                </Link></li>
              ))}
            </ul>
          ) : <p className="panel p-5 text-mute">Nenhuma tentativa de negociação por fora detectada.</p>}
        </section>
      </div>
    </div>
  );
}

// cores validadas para daltonismo (ver skill de dataviz): azul-petróleo, violeta, laranja
const REV = [
  { key: "fee", name: "Comissões (10%)", color: "#00a3ad" },
  { key: "boost", name: "Destaques", color: "#7c3aed" },
  { key: "credits", name: "Pacotes de candidaturas", color: "#f26a13" },
  { key: "subs", name: "Planos Pro", color: "#d6336c" },
];
const GMV = [{ key: "gmv", name: "GMV", color: "#00a3ad" }];
const SIGN = [
  { key: "influencers", name: "Influenciadores", color: "#00a3ad" },
  { key: "brands", name: "Marcas", color: "#7c3aed" },
];
const brlShort = (cents: number) => {
  const r = cents / 100;
  return r >= 1000 ? `R$ ${compact(r)}` : `R$ ${Math.round(r)}`;
};
const pctOf = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

function Kpi({ label, value, money }: { label: string; value: string; money?: boolean }) {
  return <div className="panel min-w-0 p-3 sm:p-4"><dt className="text-xs text-mute sm:text-sm">{label}</dt><dd className={`display mt-1 text-[clamp(1rem,4.6vw,1.5rem)] font-bold leading-tight [overflow-wrap:anywhere] ${money ? "text-jade" : ""}`}>{value}</dd></div>;
}
function Bar({ n, max, label, hollow }: { n: number; max: number; label: string; hollow?: boolean }) {
  return (
    <div className="mt-1 flex items-center gap-2 text-xs">
      <span className="h-3 flex-1">
        <span className="block h-full rounded-full" style={{ width: `${Math.max(4, (n / max) * 100)}%`, background: hollow ? "transparent" : "var(--tier)", boxShadow: hollow ? "inset 0 0 0 2px var(--tier)" : undefined }} />
      </span>
      <span className="w-28 text-mute">{n} {label}</span>
    </div>
  );
}
