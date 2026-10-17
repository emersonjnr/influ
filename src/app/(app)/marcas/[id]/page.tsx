// PERFIL DA MARCA (mesmo visual do perfil do Figma)
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, sql, desc } from "drizzle-orm";
import { db, users, deals, brandProfiles, portfolioItems } from "@/db";
import { requireUser } from "@/lib/auth";
import { activeBoosts, recordClick } from "@/lib/boosts";
import { reviewSummary } from "@/lib/reviews";
import { favoriteIds } from "@/lib/search";
import { getFeed, followersCount, followingIds } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { brl, TIER_INFO } from "@/lib/constants";
import { Medal, BoostTag } from "@/components/ui";
import { CampaignBanner, Stars } from "@/components/cards";
import { Cover, ProfileAvatar, SocialList, Portfolio, ReviewsBlock } from "@/components/profile-parts";
import { FavoriteButton } from "@/components/favorite-button";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const { id } = await params;
  const { d: boostId } = await searchParams;
  const me = await requireUser();
  const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { brand: { with: { campaigns: true } } } });
  if (!u?.brand) notFound();
  const b = u.brand;
  if (me.id !== u.id) {
    await recordClick(boostId);
    await db.update(brandProfiles).set({ profileViews: sql`${brandProfiles.profileViews} + 1` }).where(eq(brandProfiles.id, b.id));
  }
  const [summary, cases, [done], boostedCampaigns, boostedProfiles, favs, posts, nFollowers, following] = await Promise.all([
    reviewSummary(u.id, "BRAND"),
    db.select().from(portfolioItems).where(eq(portfolioItems.userId, u.id)).orderBy(desc(portfolioItems.createdAt)),
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(amount),0)::int` }).from(deals)
      .where(and(eq(deals.brandId, u.id), eq(deals.status, "CONCLUIDA"))),
    activeBoosts("CAMPANHA"),
    activeBoosts("PERFIL"),
    favoriteIds(me.id),
    getFeed(me, { authorId: u.id, limit: 6 }),
    followersCount(u.id),
    followingIds(me.id),
  ]);
  const open = b.campaigns.filter((c) => c.open);
  const mine = me.id === u.id;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <section className="overflow-hidden rounded-3xl border border-line bg-brand-soft">
        <Cover src={u.coverUrl} tier={b.tier} />
        <div className="px-5 pb-6 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <ProfileAvatar name={b.companyName} src={u.avatarUrl} />
            <div className="flex items-center gap-1 rounded-2xl bg-white p-1.5 shadow-sm">
              {!mine && me.role !== "ADMIN" && <FavoriteButton targetUserId={u.id} initial={favs.has(u.id)} />}
              {!mine && <FollowButton targetId={u.id} initial={following.has(u.id)} big />}
              {mine && <Link href="/perfil" className="btn btn-sm">Editar</Link>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <h1 className="text-[1.9rem]">{b.companyName}</h1><span className="text-sm text-mute">(Marca)</span>
            {boostedProfiles.has(u.id) && <BoostTag />}
          </div>
          <p className="capitalize text-ink-soft">{b.segment} · {u.city}/{u.state}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3"><Medal tier={b.tier} /><Stars rating={b.rating} count={b.reviewsCount} />
            <span className="text-sm text-mute">{nFollowers} seguidores na Influ · {done.n} parcerias · {brl(done.total)} investidos</span>
          </div>
          <div className="mt-4"><SocialList links={{ ...(b.website ? { SITE: b.website } : {}), ...b.socialLinks }} /></div>
          <h2 className="mt-6 text-lg">Sobre</h2>
          <p className="mt-2 rounded-2xl border-2 border-brand bg-white p-4 text-ink-soft">{b.description}</p>
          {b.lookingFor && (
            <>
              <h2 className="mt-6 text-lg">Que influenciador procuramos</h2>
              <p className="mt-2 rounded-2xl bg-ink p-4 text-white/90">{b.lookingFor}</p>
            </>
          )}
          <p className="mt-4 text-xs text-mute">Nível {TIER_INFO[b.tier].label}: {TIER_INFO[b.tier].brand}</p>
        </div>
      </section>

      <section id="campanhas" className="scroll-mt-24">
        <h2 className="section-title mb-4">Campanhas abertas ({open.length})</h2>
        {open.length ? (
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {open.map((c) => <li key={c.id}><CampaignBanner c={{ ...c, company: b.companyName, brandAvatar: u.avatarUrl, boostId: boostedCampaigns.get(c.id) ?? null }} /></li>)}
          </ul>
        ) : <p className="text-mute">Nenhuma campanha aberta no momento.</p>}
      </section>

      <section>
        <h2 className="section-title mb-4">Publicações</h2>
        {posts.length ? (
          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 lg:grid-cols-3">{posts.map((x) => <PostCard key={x.id} p={toPostView(x)} meId={me.id} />)}</div>
        ) : <p className="text-mute">Ainda sem publicações no feed.</p>}
      </section>

      <section>
        <h2 className="section-title mb-4">Cases</h2>
        <Portfolio items={cases} empty="A marca ainda não publicou cases." />
      </section>

      <section>
        <h2 className="section-title mb-4">O que os influenciadores dizem</h2>
        <ReviewsBlock list={summary.list} criteria={summary.criteria} empty="Sem avaliações ainda." />
      </section>
      {mine && <p className="text-center text-sm text-mute">{b.profileViews} visitas ao perfil · <Link href="/destaque" className="font-semibold text-pink underline">Destacar marca ou campanha</Link></p>}
    </div>
  );
}
