import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, boosts, campaigns } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { BOOST_PLANS, BOOST_SLOTS, TIERS, TIER_INFO, boostPrice, brl, dateBR, visibleTiers } from "@/lib/constants";
import { Medal, PageTitle } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { buyBoostAction } from "@/app/actions";
import { discounted } from "@/lib/boosts";
import { planLimits } from "@/lib/plans";
import { liveCampaign } from "@/lib/visible";

export const metadata = { title: "Destaque" };

export default async function Destaque({ searchParams }: { searchParams: Promise<{ campanha?: string }> }) {
  const me = await requireUser();
  if (me.role === "ADMIN") redirect("/admin");
  const { campanha } = await searchParams;
  const tier = userTier(me);
  const isBrand = me.role === "BRAND";
  const myCampaigns = isBrand ? await db.select().from(campaigns).where(and(eq(campaigns.brandId, me.brand!.id), liveCampaign())) : [];
  const history = await db.query.boosts.findMany({ where: eq(boosts.userId, me.id), orderBy: desc(boosts.createdAt), with: { campaign: true } });
  const now = new Date();
  const off = planLimits(me).boostDiscount;
  const audience = visibleTiers(tier).map((t) => TIER_INFO[t].label).join(", ");

  return (
    <div className="flex flex-col gap-8">
      <PageTitle title="Fique em destaque"
        sub={`Apareça no topo das buscas de ${isBrand ? "influenciadores" : "marcas"} dos níveis ${audience}. Até ${BOOST_SLOTS} destaques por busca, em revezamento, sempre com o selo “Destaque”.`} />

      <ActionForm action={buyBoostAction} className="flex flex-col gap-5">
        {isBrand && (
          <fieldset className="panel p-5">
            <legend className="sr-only">O que destacar</legend>
            <p className="display mb-3 text-lg font-bold">O que você quer destacar?</p>
            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-3 rounded-xl border-[1.5px] border-line p-3 has-[:checked]:border-plum has-[:checked]:bg-plum-soft">
                <input type="radio" name="target" value="PERFIL" defaultChecked={!campanha} className="mt-1 accent-plum" />
                <span><b>A marca</b><span className="block text-sm text-mute">Aparece em “Marcas em destaque” no início e na busca dos influenciadores.</span></span>
              </label>
              {myCampaigns.map((c) => (
                <label key={c.id} className="flex items-start gap-3 rounded-xl border-[1.5px] border-line p-3 has-[:checked]:border-plum has-[:checked]:bg-plum-soft">
                  <input type="radio" name="target" value={c.id} defaultChecked={campanha === c.id} className="mt-1 accent-plum" />
                  <span><b>Campanha: {c.title}</b><span className="block text-sm text-mute">Fica no topo da lista de campanhas abertas. Ideal para receber candidaturas rápido.</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend className="display mb-3 text-lg font-bold">Escolha o período</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {BOOST_PLANS.map((p, i) => {
              const full = boostPrice(tier, p.days), price = discounted(full, off);
              return (
                <label key={p.days} className="panel relative cursor-pointer p-5 has-[:checked]:border-ink has-[:checked]:ring-2 has-[:checked]:ring-ink">
                  <input type="radio" name="days" value={p.days} defaultChecked={i === 1} className="sr-only" />
                  {i === 2 && <span className="absolute right-4 top-4 rounded-full bg-jade-soft px-2 py-0.5 text-xs font-bold text-jade">Melhor preço por dia</span>}
                  <p className="font-semibold text-ink-soft">{p.label}</p>
                  <p className="display mt-1 text-[2rem] font-extrabold">{brl(price)}</p>
                  {off > 0 && <p className="text-xs font-semibold text-violet"><s className="text-mute">{brl(full)}</s> · {off * 100}% off do Pro</p>}
                  <p className="text-sm text-mute">{brl(Math.round(price / p.days))} por dia</p>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <p className="text-sm text-mute">Pago com o saldo da carteira · seu nível: <Medal tier={tier} /></p>
            <p className="font-semibold">Saldo disponível: {brl(me.balance)} <Link href="/carteira" className="ml-2 text-sm text-plum underline">Adicionar saldo</Link></p>
          </div>
          <BoostSubmit isBrand={isBrand} />
        </div>
      </ActionForm>

      <section>
        <h2 className="mb-3 text-xl font-bold">Seus destaques</h2>
        {history.length ? (
          <div className="panel overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-mute">
                <tr className="border-b border-line">
                  <th className="p-3 font-semibold">O quê</th><th className="p-3 font-semibold">Período</th><th className="p-3 font-semibold">Situação</th>
                  <th className="p-3 text-right font-semibold">Aparições</th><th className="p-3 text-right font-semibold">Cliques</th>
                  <th className="p-3 text-right font-semibold">Taxa de clique</th><th className="p-3 text-right font-semibold">Valor</th>
                </tr>
              </thead>
              <tbody>
                {history.map((b) => {
                  const state = b.endsAt < now ? "Encerrado" : b.startsAt > now ? "Agendado" : "Ativo";
                  return (
                    <tr key={b.id} className="border-b border-line last:border-0">
                      <td className="p-3 font-semibold">{b.kind === "CAMPANHA" ? b.campaign?.title : "Perfil"}</td>
                      <td className="p-3">{dateBR(b.startsAt)} a {dateBR(b.endsAt)}</td>
                      <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${state === "Ativo" ? "bg-jade-soft text-jade" : state === "Agendado" ? "bg-plum-soft text-plum" : "bg-bg text-mute"}`}>{state}</span></td>
                      <td className="p-3 text-right">{b.impressions.toLocaleString("pt-BR")}</td>
                      <td className="p-3 text-right">{b.clicks.toLocaleString("pt-BR")}</td>
                      <td className="p-3 text-right">{b.impressions ? `${((b.clicks / b.impressions) * 100).toFixed(1)}%` : "—"}</td>
                      <td className="p-3 text-right">{brl(b.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="panel p-5 text-mute">Você ainda não usou destaque. Os números de aparições e cliques aparecem aqui assim que ativar.</p>}
      </section>

      <section>
        <h2 className="mb-1 text-xl font-bold">Tabela de preços por nível</h2>
        <p className="mb-3 text-sm text-mute">O preço acompanha o nível: quanto maior o público e as verbas envolvidas, mais vale aparecer no topo.</p>
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead><tr className="border-b border-line text-left text-mute"><th className="p-3 font-semibold">Nível</th>{BOOST_PLANS.map((p) => <th key={p.days} className="p-3 text-right font-semibold">{p.label}</th>)}</tr></thead>
            <tbody>
              {TIERS.map((t) => (
                <tr key={t} className={`border-b border-line last:border-0 ${t === tier ? "bg-plum-soft" : ""}`}>
                  <td className="p-3"><Medal tier={t} /></td>
                  {BOOST_PLANS.map((p) => <td key={p.days} className="p-3 text-right font-semibold">{brl(boostPrice(t, p.days))}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function BoostSubmit({ isBrand }: { isBrand: boolean }) {
  return (
    <>
      {/* "kind" e "campaignId" são derivados do campo "target" no servidor */}
      {!isBrand && <input type="hidden" name="target" value="PERFIL" />}
      <SubmitButton className="btn btn-money h-12 px-6" pending="Ativando…">Ativar destaque</SubmitButton>
    </>
  );
}
