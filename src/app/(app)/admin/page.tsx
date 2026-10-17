import Link from "next/link";
import { desc, eq, gt, sql } from "drizzle-orm";
import { db, deals, messages, users } from "@/db";
import { resetStrikesAction } from "@/app/actions";
import { requireUser } from "@/lib/auth";
import { STATUS_INFO, TIERS, TIER_INFO, brl } from "@/lib/constants";
import { Medal, PageTitle, StatusPill } from "@/components/ui";
import type { DealStatus, Tier } from "@/db/schema";

export const metadata = { title: "Admin" };

export default async function Admin() {
  await requireUser("ADMIN");
  const q = <T,>(s: ReturnType<typeof sql>) => db.execute(s).then((r) => r.rows as T[]);

  const [m] = await q<{ gmv: number; revenue: number; boostRevenue: number; activeBoosts: number; held: number; users: number; flagged: number }>(sql`
    select
      (select coalesce(sum(amount),0)::int from deals where paid_at is not null) as gmv,
      (select coalesce(sum(amount),0)::int from transactions where type = 'TAXA') as revenue,
      (select coalesce(-sum(amount),0)::int from transactions where type = 'DESTAQUE') as "boostRevenue",
      (select count(*)::int from boosts where starts_at <= now() and ends_at > now()) as "activeBoosts",
      (select coalesce(sum(escrow_amount),0)::int from deals) as held,
      (select count(*)::int from users where role <> 'ADMIN') as users,
      (select count(*)::int from messages where flagged) as flagged`);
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
      <PageTitle title="Painel da plataforma" sub="Os números que um investidor pergunta: volume transacionado, receita, dinheiro sob custódia e saúde do marketplace." />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Receita total" value={brl(m.revenue + m.boostRevenue)} money />
        <Kpi label="Receita de comissões (10%)" value={brl(m.revenue)} money />
        <Kpi label={`Receita de destaques (${m.activeBoosts} ativos)`} value={brl(m.boostRevenue)} money />
        <Kpi label="Volume transacionado (GMV)" value={brl(m.gmv)} />
        <Kpi label="Retido em escrow" value={brl(m.held)} money />
        <Kpi label="Usuários" value={String(m.users)} />
        <Kpi label="Mensagens bloqueadas p/ desvio" value={String(m.flagged)} />
      </dl>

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
          <h2 className="mb-3 text-xl font-bold">Moderação: contatos externos</h2>
          {offenders.length > 0 && (
            <ul className="panel mb-3 divide-y divide-line">
              {offenders.map((u) => {
                const blocked = u.chatBlockedUntil && u.chatBlockedUntil > new Date();
                return (
                  <li key={u.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                    <span className="min-w-0 flex-1"><b>{u.brand?.companyName ?? u.name}</b> · {u.strikes} advertência{u.strikes > 1 ? "s" : ""}
                      {blocked && <span className="ml-1 text-danger">· chat bloqueado até {u.chatBlockedUntil!.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>}</span>
                    <form action={resetStrikesAction}><input type="hidden" name="userId" value={u.id} />
                      <button className="btn btn-ghost btn-sm">{blocked ? "Desbloquear" : "Zerar"}</button>
                    </form>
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

function Kpi({ label, value, money }: { label: string; value: string; money?: boolean }) {
  return <div className="panel p-4"><dt className="text-sm text-mute">{label}</dt><dd className={`display mt-1 text-[1.5rem] font-bold ${money ? "text-jade" : ""}`}>{value}</dd></div>;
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
