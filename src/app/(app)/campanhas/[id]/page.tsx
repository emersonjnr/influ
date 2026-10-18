import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, campaigns, deals } from "@/db";
import { requireUser } from "@/lib/auth";
import { searchInfluencers } from "@/lib/search";
import { recordClick } from "@/lib/boosts";
import { brl, canInteract, compact, dateBR, TIER_INFO } from "@/lib/constants";
import { Avatar, Medal, Platforms, StatusPill, Stars, MatchRing } from "@/components/ui";
import { toggleCampaignAction, rescheduleCampaignAction, duplicateCampaignAction } from "@/app/actions";
import { productsByIds } from "@/lib/products";
import { ProductGrid } from "@/components/product-grid";
import { ActionForm } from "@/components/forms";
import { ScheduleField } from "@/components/ai-text";
import { isLive } from "@/lib/visible";
import { planLimits } from "@/lib/plans";
import { nowLocalInput } from "@/lib/constants";

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string; copia?: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const { d: boostId, copia } = await searchParams;
  const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, id), with: { brand: { with: { user: true } } } });
  if (!c) notFound();
  const owner = me.brand?.id === c.brandId;
  const scheduled = !!c.publishAt && c.publishAt > new Date();
  const products = (await productsByIds(c.productIds)).filter((p) => p.active || owner);
  // campanha agendada: só a marca (e a equipe) veem antes da hora
  if (scheduled && !owner && me.role !== "ADMIN") notFound();
  if (!owner) await recordClick(boostId); // clique vindo do destaque pago
  const mine = me.influencer
    ? await db.query.deals.findFirst({ where: and(eq(deals.campaignId, c.id), eq(deals.influencerId, me.id)) })
    : null;
  const allowed = !me.influencer || canInteract(me.influencer.tier, c.tier);
  const applicants = owner
    ? await db.query.deals.findMany({ where: eq(deals.campaignId, c.id), with: { influencer: { with: { influencer: true } } } })
    : [];
  const suggestions = owner
    ? (await searchInfluencers({ niches: c.niches, platforms: c.platforms }, c.tier,
        { niches: c.niches, platforms: c.platforms, state: c.state, city: c.city, tier: c.tier, budget: c.budget }, "match")).slice(0, 5)
    : [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_21rem]">
      <article className="panel overflow-hidden p-5 sm:p-7">
        {c.imageUrl && (
          <img src={c.imageUrl} alt={`Imagem da campanha ${c.title}`}
            className="-mx-5 -mt-5 mb-5 aspect-[16/7] w-[calc(100%+2.5rem)] max-w-none object-cover sm:-mx-7 sm:-mt-7 sm:mb-6 sm:w-[calc(100%+3.5rem)]" />
        )}
        <Link href={`/marcas/${c.brand.userId}`} className="flex items-center gap-3 hover:text-plum">
          <Avatar name={c.brand.companyName} size={42} src={c.brand.user.avatarUrl} />
          <div><p className="font-semibold">{c.brand.companyName}</p><p className="text-sm text-mute">{c.brand.segment} · {c.brand.user.city}/{c.brand.user.state}</p></div>
        </Link>
        {owner && scheduled && (
          <p className="mt-4 rounded-xl bg-violet/10 p-3 text-sm font-semibold text-violet" data-testid="scheduled-banner">
            🗓️ Agendada: aparece para os criadores em {dateBR(c.publishAt, true)}. Até lá, só você vê.
          </p>
        )}
        <h1 className="mt-5 text-[2rem] font-bold">{c.title}</h1>
        {c.summary && <p className="mt-1 text-lg font-semibold text-ink-soft">{c.summary}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Medal tier={c.tier} /><Platforms list={c.platforms} />
          {!c.open && <span className="tag bg-danger-soft text-danger">Encerrada</span>}
        </div>
        <p className="mt-5 max-w-[65ch] whitespace-pre-line text-[1.02rem] text-ink-soft">{c.description}</p>
        {owner && copia && <p className="mt-4 rounded-xl bg-jade-soft p-3 text-sm text-jade">Cópia criada e já aberta. Ajuste o título ou os produtos se quiser separar a campanha.</p>}
        {products.length > 0 && (
          <section className="mt-6" data-testid="campaign-products">
            <h2 className="text-lg font-bold">Produtos desta campanha</h2>
            <ProductGrid items={products} />
          </section>
        )}
        <h2 className="mt-6 text-lg font-bold">O que precisa ser entregue</h2>
        <p className="mt-1 whitespace-pre-line text-ink-soft">{c.deliverables}</p>
        <div className="mt-5 flex flex-wrap gap-1">{c.niches.map((n) => <span key={n} className="tag">{n}</span>)}</div>
        <p className="mt-5 text-sm text-mute">
          {c.city ? `Campanha local: ${c.city}/${c.state}.` : "Campanha para todo o Brasil."} Publicada em {dateBR(c.createdAt)}.
        </p>
      </article>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="panel p-5">
          <p className="text-sm text-mute">Orçamento da campanha</p>
          <p className="display text-3xl font-bold text-jade">{brl(c.budget)}</p>
          <p className="mt-1 text-xs text-mute">Pagamento retido pela Influ até a entrega ser aprovada.</p>
          {me.influencer && (
            mine ? <Link href={`/parcerias/${mine.id}`} className="btn mt-4 w-full">Abrir minha negociação</Link>
            : !allowed ? <p className="mt-4 rounded-xl bg-alert-soft p-3 text-sm text-alert">Campanha de nível {TIER_INFO[c.tier].label}, fora do seu alcance de níveis.</p>
            : isLive(c) ? <Link href={`/parcerias/nova?com=${c.brand.userId}&campanha=${c.id}`} className="btn mt-4 w-full">Quero participar</Link>
            : null
          )}
          {owner && !scheduled && (
            <Link href={`/destaque?campanha=${c.id}`} className="btn mt-4 w-full">Destacar esta campanha</Link>
          )}
          {owner && scheduled && (
            <div className="mt-4 flex flex-col gap-2">
              <ActionForm action={rescheduleCampaignAction} hidden={{ id: c.id, now: "1" }}>
                <button className="btn w-full">Publicar agora</button>
              </ActionForm>
              <details className="rounded-xl border border-line p-2">
                <summary className="cursor-pointer text-sm font-semibold">Mudar a data</summary>
                <ActionForm action={rescheduleCampaignAction} hidden={{ id: c.id }} className="mt-2 flex flex-col gap-2">
                  <ScheduleField allowed={planLimits(me).schedule} min={nowLocalInput(10)} />
                  <button className="btn btn-ghost btn-sm">Salvar nova data</button>
                </ActionForm>
              </details>
            </div>
          )}
          {owner && (
            <ActionForm action={duplicateCampaignAction} hidden={{ id: c.id }} className="mt-2">
              <button className="btn btn-ghost w-full">Duplicar campanha</button>
            </ActionForm>
          )}
          {owner && (
            <ActionForm action={toggleCampaignAction} hidden={{ id: c.id }} className="mt-2">
              <button className="btn btn-ghost w-full">{c.open ? "Encerrar inscrições" : "Reabrir campanha"}</button>
            </ActionForm>
          )}
        </div>

        {owner && (
          <div className="panel p-5">
            <h2 className="font-bold">Interessados ({applicants.length})</h2>
            {applicants.length ? (
              <ul className="mt-3 flex flex-col gap-2">
                {applicants.map((d) => (
                  <li key={d.id}>
                    <Link href={`/parcerias/${d.id}`} className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-bg">
                      <Avatar name={d.influencer.name} size={34} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{d.influencer.name}</span>
                      <StatusPill status={d.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-sm text-mute">Ninguém se candidatou ainda. Convide um dos perfis sugeridos abaixo.</p>}
          </div>
        )}

        {owner && suggestions.length > 0 && (
          <div className="panel p-5">
            <h2 className="font-bold">Perfis mais compatíveis</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {suggestions.map((s) => (
                <li key={s.id}>
                  <Link href={`/influenciadores/${s.userId}`} className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-bg">
                    <Avatar name={s.name} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{s.name}</span>
                      <span className="block text-xs text-mute">{compact(s.followers)} · <Stars rating={s.rating} count={s.reviewsCount} /></span>
                    </span>
                    <MatchRing score={s.score} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
