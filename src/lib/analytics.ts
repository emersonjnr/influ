// ============================================================
// Números do marketplace para o painel do admin (e para o pitch).
// Tudo calculado direto do banco, mês a mês (fuso de Brasília).
// ============================================================
import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

const q = <T,>(s: ReturnType<typeof sql>) => db.execute(s).then((r) => r.rows as T[]);
const MONTHS = 6;

export type MonthRow = { month: string; label: string };
const monthsSeries = sql`
  select to_char(m, 'YYYY-MM') as month, m
  from generate_series(date_trunc('month', now() at time zone 'America/Sao_Paulo') - interval '${sql.raw(String(MONTHS - 1))} months',
                       date_trunc('month', now() at time zone 'America/Sao_Paulo'), interval '1 month') m`;
const LABEL = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (ym: string) => `${LABEL[Number(ym.slice(5, 7)) - 1]}/${ym.slice(2, 4)}`;

export async function marketplaceAnalytics() {
  const [revenue, signups, funnel, niches, kpis, tiers] = await Promise.all([
    // receita por fonte e volume transacionado, por mês
    q<{ month: string; fee: number; boost: number; credits: number; subs: number; gmv: number }>(sql`
      with months as (${monthsSeries})
      select months.month,
        coalesce(sum(t.amount) filter (where t.type = 'TAXA'), 0)::int as fee,
        coalesce(-sum(t.amount) filter (where t.type = 'DESTAQUE'), 0)::int as boost,
        coalesce(-sum(t.amount) filter (where t.type = 'CREDITOS'), 0)::int as credits,
        coalesce(-sum(t.amount) filter (where t.type = 'ASSINATURA'), 0)::int as subs,
        coalesce(sum(-t.amount) filter (where t.type = 'RETENCAO'), 0)::int as gmv
      from months left join transactions t on to_char(t.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM') = months.month
      group by months.month order by months.month`),
    // novos cadastros por mês
    q<{ month: string; influencers: number; brands: number }>(sql`
      with months as (${monthsSeries})
      select months.month,
        count(u.id) filter (where u.role = 'INFLUENCER')::int as influencers,
        count(u.id) filter (where u.role = 'BRAND')::int as brands
      from months left join users u on to_char(u.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM') = months.month
      group by months.month order by months.month`),
    // funil: de cada 100 propostas, quantas viram contrato, pagamento e entrega concluída
    q<{ proposals: number; contracted: number; paid: number; done: number }>(sql`
      select count(*)::int as proposals,
        count(*) filter (where status not in ('NEGOCIACAO','CANCELADA') or contract_hash is not null)::int as contracted,
        count(*) filter (where paid_at is not null)::int as paid,
        count(*) filter (where status = 'CONCLUIDA')::int as done
      from deals where created_at > now() - interval '${sql.raw(String(MONTHS))} months'`),
    // nichos que mais movimentam dinheiro
    q<{ niche: string; gmv: number; deals: number }>(sql`
      select n as niche, sum(d.amount)::int as gmv, count(*)::int as deals
      from deals d join influencer_profiles p on p.user_id = d.influencer_id, unnest(p.niches[1:1]) n
      where d.status = 'CONCLUIDA' group by n order by gmv desc limit 6`),
    // indicadores de saúde do marketplace
    q<{ takeRate: number; avgTicket: number; repeatBrands: number; activeBrands: number; responseRate: number; daysToClose: number; campaignsWithApplicants: number; openCampaigns: number; managed: number; agencies: number; influencers: number;
      couponSales: number; couponUses: number; reach: number; withResults: number; cpm: number; recurring: number; collabsOpen: number; referred: number; whatsapp: number; barterDeals: number }>(sql`
      select
        coalesce((select sum(amount) from transactions where type = 'TAXA')::float
           / nullif((select sum(amount) from deals where status = 'CONCLUIDA'), 0) * 100, 0) as "takeRate",
        (select coalesce(avg(amount), 0)::int from deals where status = 'CONCLUIDA') as "avgTicket",
        (select count(*)::int from (select brand_id from deals where status = 'CONCLUIDA' group by brand_id having count(*) >= 2) x) as "repeatBrands",
        (select count(distinct brand_id)::int from deals where status = 'CONCLUIDA') as "activeBrands",
        (select coalesce(100.0 * count(*) filter (where exists (select 1 from messages m where m.deal_id = d.id and m.sender_id = d.influencer_id and not m.is_system)) / nullif(count(*), 0), 0)::float
           from deals d where d.created_by_id = d.brand_id) as "responseRate",
        (select coalesce(avg(extract(epoch from completed_at - created_at) / 86400), 0)::float from deals where status = 'CONCLUIDA') as "daysToClose",
        (select count(*)::int from campaigns c where c.open and exists (select 1 from deals d where d.campaign_id = c.id)) as "campaignsWithApplicants",
        (select count(*)::int from campaigns where open) as "openCampaigns",
        (select count(*)::int from agency_members where status = 'ATIVO') as managed,
        (select count(*)::int from users where role = 'AGENCY') as agencies,
        (select count(*)::int from users where role = 'INFLUENCER') as influencers,
        (select coalesce(sum(amount),0)::int from coupon_uses) as "couponSales",
        (select count(*)::int from coupon_uses) as "couponUses",
        (select coalesce(sum(metrics_reach),0)::bigint::float from deals where metrics_submitted_at is not null) as reach,
        (select count(*)::int from deals where metrics_submitted_at is not null) as "withResults",
        (select coalesce(sum(amount + barter_value)::float / nullif(sum(metrics_reach),0) * 1000, 0) from deals where metrics_submitted_at is not null and metrics_reach > 0) as cpm,
        (select count(*)::int from deals where recurring and recurring_ended_at is null and status <> 'CANCELADA') as recurring,
        (select count(*)::int from collabs where open) as "collabsOpen",
        (select count(*)::int from users where referred_by_id is not null) as referred,
        (select count(*)::int from users where whatsapp_opt_in) as whatsapp,
        (select count(*)::int from deals where payment_type <> 'DINHEIRO') as "barterDeals"`),
    // volume por nível (mostra que o modelo funciona do Bronze ao Diamante)
    q<{ tier: string; gmv: number; deals: number }>(sql`
      select p.tier::text as tier, coalesce(sum(d.amount), 0)::int as gmv, count(d.id)::int as deals
      from influencer_profiles p left join deals d on d.influencer_id = p.user_id and d.status = 'CONCLUIDA'
      group by p.tier order by array_position(array['BRONZE','PRATA','OURO','DIAMANTE'], p.tier::text)`),
  ]);
  return {
    // o mês atual ainda não acabou: marcamos com * para ninguém ler como "queda"
    revenue: revenue.map((r, i) => ({ ...r, label: label(r.month) + (i === revenue.length - 1 ? "*" : "") })),
    signups: signups.map((r, i) => ({ ...r, label: label(r.month) + (i === signups.length - 1 ? "*" : "") })),
    funnel: funnel[0], niches, kpis: kpis[0], tiers,
  };
}
