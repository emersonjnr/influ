// PERFIL DO INFLUENCIADOR (tela "Profile" do Figma)
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, users, deals, influencerProfiles, portfolioItems, socialAccounts } from "@/db";
import { requireUser } from "@/lib/auth";
import { explainMatch, aiEnabled } from "@/lib/ai";
import { matchScore } from "@/lib/match";
import { recordClick, activeBoosts } from "@/lib/boosts";
import { reviewSummary } from "@/lib/reviews";
import { favoriteIds } from "@/lib/search";
import { getFeed, followersCount, followingIds } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { canInteract, compact, dateBR, PLATFORM_LABEL, TIER_INFO } from "@/lib/constants";
import { Medal, MatchRing, BoostTag } from "@/components/ui";
import { PlatformIcon, ServiceCard, Stars } from "@/components/cards";
import { Cover, ProfileAvatar, Portfolio, ReviewsBlock } from "@/components/profile-parts";
import { FavoriteButton } from "@/components/favorite-button";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { AgeDonut, NetworkBars } from "@/components/stats";

export default async function InfluencerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const { id } = await params;
  const { d: boostId } = await searchParams;
  const me = await requireUser();
  const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { influencer: { with: { offers: true } } } });
  if (!u?.influencer) notFound();
  const p = u.influencer;

  // métricas: visitas ao perfil e cliques vindos do destaque pago
  if (me.id !== u.id) {
    await db.update(influencerProfiles).set({ profileViews: sql`${influencerProfiles.profileViews} + 1` }).where(eq(influencerProfiles.id, p.id));
    await recordClick(boostId);
  }

  const [summary, portfolio, [done], boosted, accounts, favs, history, posts, nFollowers, following] = await Promise.all([
    reviewSummary(u.id, "INFLUENCER"),
    db.select().from(portfolioItems).where(eq(portfolioItems.userId, u.id)).orderBy(desc(portfolioItems.createdAt)),
    db.select({ n: sql<number>`count(*)::int` }).from(deals).where(and(eq(deals.influencerId, u.id), eq(deals.status, "CONCLUIDA"))),
    activeBoosts("PERFIL"),
    db.select().from(socialAccounts).where(eq(socialAccounts.userId, u.id)).orderBy(desc(socialAccounts.followers)),
    favoriteIds(me.id),
    db.query.deals.findMany({
      where: and(eq(deals.influencerId, u.id), eq(deals.status, "CONCLUIDA")), orderBy: desc(deals.completedAt), limit: 6,
      with: { brand: { with: { brand: true } } },
    }),
    getFeed(me, { authorId: u.id, limit: 6 }),
    followersCount(u.id),
    followingIds(me.id),
  ]);
  const services = p.offers.filter((o) => o.active).sort((a, b) => a.price - b.price);

  const isBrand = me.role === "BRAND" && me.brand;
  const allowed = !isBrand || canInteract(me.brand!.tier, p.tier);
  const score = isBrand
    ? matchScore({ niches: [me.brand!.segment], platforms: [], state: me.state, city: me.city, tier: me.brand!.tier },
        { ...p, city: u.city, state: u.state, price: p.priceFrom })
    : null;
  const mine = me.id === u.id;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      {/* cabeçalho (Figma): capa, foto, ações, nome, seguidores */}
      <section className="overflow-hidden rounded-3xl border border-line bg-brand-soft">
        <Cover src={u.coverUrl} tier={p.tier} />
        <div className="px-5 pb-6 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <ProfileAvatar name={u.name} src={u.avatarUrl} />
            <div className="flex items-center gap-1 rounded-2xl bg-white p-1.5 shadow-sm">
              <a href="#estatisticas" className="grid size-10 place-items-center rounded-xl text-ink-soft hover:bg-brand-soft" title="Estatísticas">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden><path d="M4 20V10M9 20V6M14 20v-8M19 20V4M3 20h18" /></svg>
              </a>
              {!mine && me.role !== "ADMIN" && <FavoriteButton targetUserId={u.id} initial={favs.has(u.id)} />}
              {!mine && <FollowButton targetId={u.id} initial={following.has(u.id)} big />}
              {isBrand && allowed && <Link href={`/parcerias/nova?com=${u.id}`} className="btn btn-hot btn-sm">Propor</Link>}
              {mine && <Link href="/perfil" className="btn btn-sm">Editar</Link>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="text-[1.9rem]">{u.name}</h1>
            <span className="text-sm text-mute">(Influenciador)</span>
            {boosted.has(u.id) && <BoostTag />}
          </div>
          <p className="text-ink-soft">{p.handle} · {u.city}/{u.state}</p>
          <p className="mt-1"><span className="underline decoration-brand decoration-2 underline-offset-4">Seguidores</span>: <b>{compact(p.followers)}</b> <span className="text-sm text-mute">· {nFollowers} na Influ · {done.n} parcerias concluídas</span></p>
          <div className="mt-2 flex flex-wrap items-center gap-3"><Medal tier={p.tier} /><Stars rating={p.rating} count={p.reviewsCount} />
            {score !== null && <span className="flex items-center gap-2 text-xs text-mute"><MatchRing score={score} />compatível com sua marca</span>}
          </div>

          {/* Mídias */}
          {accounts.length > 0 && (
            <>
              <h2 className="mt-6 text-lg">Mídias</h2>
              <ul className="mt-2 grid grid-cols-2 gap-2 rounded-2xl border-2 border-brand bg-white p-3 sm:grid-cols-4">
                {accounts.map((a) => (
                  <li key={a.id}>
                    <a href={a.url ?? "#"} target="_blank" rel="noopener noreferrer nofollow" className="flex flex-col items-center gap-1 rounded-xl p-2 text-center hover:bg-brand-soft">
                      <span className="text-xs font-semibold text-ink-soft">{PLATFORM_LABEL[a.platform]}</span>
                      <PlatformIcon p={a.platform} size={32} />
                      <b className="text-sm">{compact(a.followers)}</b>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}

          <h2 className="mt-6 text-lg">Tags</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {p.niches.map((n) => <li key={n} className="rounded-full border-2 border-brand bg-white px-4 py-1 text-sm font-bold capitalize text-brand-deep">{n}</li>)}
          </ul>

          <h2 className="mt-6 text-lg">Sobre</h2>
          <p className="mt-2 rounded-2xl border-2 border-brand bg-white p-4 text-ink-soft">{p.bio}</p>
        </div>
      </section>

      {!allowed && (
        <p className="rounded-2xl bg-alert-soft p-4 text-sm text-alert">
          Sua marca é nível {TIER_INFO[me.brand!.tier].label} e este perfil é {TIER_INFO[p.tier].label}. A Influ só conecta níveis iguais ou vizinhos.
        </p>
      )}

      {isBrand && allowed && aiEnabled() && (
        <section className="rounded-3xl border border-brand/30 bg-brand-soft p-5">
          <h2 className="text-lg">Por que combina com a {me.brand!.companyName}</h2>
          <Suspense fallback={<p className="mt-2 text-sm text-mute">A IA está analisando os dois perfis…</p>}>
            <MatchExplanation brand={`${me.brand!.companyName} (${me.brand!.segment}), ${me.city}/${me.state}: ${me.brand!.description}`}
              influencer={`${u.name} ${p.handle}, ${u.city}/${u.state}, ${p.followers} seguidores, engajamento ${p.engagementRate}%, nichos ${p.niches.join(", ")}, redes ${p.platforms.join(", ")}. Bio: ${p.bio}`} />
          </Suspense>
        </section>
      )}

      {/* Serviços */}
      <section id="servicos" className="scroll-mt-24">
        <h2 className="section-title mb-4">Serviços</h2>
        {services.length ? (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
            {services.map((s) => (
              <li key={s.id}><ServiceCard s={{ ...s, userId: u.id, name: u.name, avatarUrl: u.avatarUrl, handle: p.handle, rating: p.rating, reviewsCount: p.reviewsCount }} /></li>
            ))}
          </ul>
        ) : <p className="text-mute">Nenhum serviço cadastrado ainda.</p>}
      </section>

      {/* Publicações */}
      <section>
        <h2 className="section-title mb-4">Publicações</h2>
        {posts.length ? (
          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((x) => <PostCard key={x.id} p={toPostView(x)} meId={me.id} />)}
          </div>
        ) : <p className="text-mute">Ainda sem publicações no feed.</p>}
      </section>

      <section>
        <h2 className="section-title mb-4">Portfólio</h2>
        <Portfolio items={portfolio} empty="Nenhum trabalho publicado no portfólio ainda." />
      </section>

      {/* Estatísticas (Figma) */}
      <section id="estatisticas" className="scroll-mt-24 rounded-3xl border border-line bg-white p-5 sm:p-7">
        <h2 className="section-title text-center">Estatísticas</h2>
        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <h3 className="mb-3 text-lg">Redes sociais</h3>
            <NetworkBars networks={accounts.map((a) => ({ platform: a.platform, followers: a.followers }))} />
            <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-2xl bg-bg p-3"><dt className="text-xs text-mute">Engajamento</dt><dd className="font-extrabold">{p.engagementRate.toFixed(1)}%</dd></div>
              <div className="rounded-2xl bg-bg p-3"><dt className="text-xs text-mute">Público feminino</dt><dd className="font-extrabold">{p.audienceFemalePct != null ? `${p.audienceFemalePct}%` : "—"}</dd></div>
              <div className="rounded-2xl bg-bg p-3"><dt className="text-xs text-mute">Cidade principal</dt><dd className="truncate text-sm font-extrabold">{p.audienceTopCity ?? "—"}</dd></div>
            </dl>
          </div>
          <div>
            <h3 className="mb-3 text-lg">Faixa etária do público</h3>
            <AgeDonut ages={p.audienceAges} />
          </div>
        </div>
        <p className="mt-4 text-xs text-mute">Dados informados pelo influenciador. Na V2 serão confirmados pelas APIs oficiais das redes.</p>
      </section>

      <section>
        <h2 className="section-title mb-4">Parcerias concluídas na Influ</h2>
        {history.length ? (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
            {history.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className="min-w-0 truncate"><b>{d.brand.brand?.companyName}</b> · {d.showcaseBrand && d.showcaseInfluencer ? d.title : "parceria privada"}</span>
                <span className="shrink-0 text-mute">{PLATFORM_LABEL[d.platform]} · {dateBR(d.completedAt)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-mute">Ainda sem parcerias concluídas na Influ.</p>}
      </section>

      <section>
        <h2 className="section-title mb-4">Avaliações de marcas</h2>
        <ReviewsBlock list={summary.list} criteria={summary.criteria} empty="As avaliações aparecem aqui depois das primeiras parcerias concluídas." />
      </section>

      {mine && <p className="text-center text-sm text-mute">{p.profileViews} visitas ao seu perfil · <Link href="/destaque" className="font-semibold text-pink underline">Ficar em destaque</Link></p>}
    </div>
  );
}

async function MatchExplanation({ brand, influencer }: { brand: string; influencer: string }) {
  const text = await explainMatch(brand, influencer);
  return <p className="mt-2 text-ink-soft">{text ?? "Não foi possível gerar a análise agora."}</p>;
}
