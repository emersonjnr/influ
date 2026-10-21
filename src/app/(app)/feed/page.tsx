// FEED: a rede social do Influ (telas "Home" do Figma), com carrosséis da vitrine no meio.
import Link from "next/link";
import { requireUser, userTier } from "@/lib/auth";
import { getFeed, followingIds } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { trackShown, listBrands, listCampaignBanners, listServices, networksOf } from "@/lib/vitrine";
import { searchInfluencers } from "@/lib/search";
import { brl } from "@/lib/constants";
import { Avatar, Medal } from "@/components/ui";
import { BrandTile, CampaignBanner, InfluencerTile, ServiceCard } from "@/components/cards";
import { PostCard } from "@/components/post-card";
import { Composer } from "@/components/composer";
import { FollowButton } from "@/components/follow-button";
import { recentActivity, listOpenCollabs } from "@/lib/collabs";
import { CollabCard } from "@/components/collab-card";
import { pickSponsored } from "@/lib/sponsored";
import { SponsoredWide } from "@/components/sponsored";
import { trending } from "@/lib/hype";
import { TrendingRail } from "@/components/plan-ui";

export const metadata = { title: "Feed" };

export default async function Feed({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const me = await requireUser();
  const { ver } = await searchParams;
  const onlyFollowing = ver === "seguindo";
  const tier = me.role === "ADMIN" ? null : userTier(me);
  const [posts, infl, services, brands, banners, following] = await Promise.all([
    getFeed(me, { onlyFollowing, limit: 30 }),
    searchInfluencers({}, tier, { niches: me.brand ? [me.brand.segment] : [], platforms: [], state: me.state, city: me.city, tier: tier ?? undefined }, "match"),
    listServices(tier, { limit: 8, perUser: 1 }),
    listBrands(tier, { limit: 8 }),
    listCampaignBanners(tier, 6),
    followingIds(me.id),
  ]);
  // "Acontecendo agora": parcerias fechadas, em formato compacto (sem poluir o feed com anúncios)
  const [activity, collabsOpen, ads, trend] = await Promise.all([
    recentActivity(5), listOpenCollabs(tier, 6, undefined, me.role === "INFLUENCER"),
    tier && !onlyFollowing ? pickSponsored({ id: me.id, role: me.role, tier }, 2) : Promise.resolve([]),
    trending("INFLUENCER", tier, 10),
  ]);
  const Activity = activity.length > 0 && (
    <section className="rounded-2xl border border-line bg-white p-4">
      <h2 className="font-extrabold">🔥 Acontecendo agora</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {activity.map((a) => (
          <li key={a.brandUserId}>
            <Link href={`/marcas/${a.brandUserId}`} className="flex items-center gap-2 text-sm hover:text-brand-deep">
              <Avatar name={a.company} src={a.avatar} size={28} />
              <span className="min-w-0"><b>{a.company}</b> fechou {a.collab ? `uma collab com ${a.n} criadores` : a.n > 1 ? `com ${a.n} criadores` : "uma parceria"} esta semana</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
  await trackShown([...brands, ...banners]);
  const nets = await networksOf(infl.slice(0, 8).map((p) => p.userId));
  const suggestions = infl.filter((p) => p.userId !== me.id && !following.has(p.userId)).slice(0, 5);
  const name = me.brand?.companyName ?? me.name;

  // carrosséis intercalados entre os posts, como no Figma
  const inserts: Record<number, React.ReactNode> = {
    1: (
      <Rail title="Top influ" href="/explorar?tab=influenciadores">
        {infl.slice(0, 8).map((p) => <div key={p.id} className="w-44 shrink-0"><InfluencerTile p={{ ...p, coverUrl: null, networks: nets.get(p.userId) ?? [] }} /></div>)}
      </Rail>
    ),
    3: (
      <Rail title="Serviços" href="/explorar?tab=servicos">
        {services.map((s) => <div key={s.id} className="w-48 shrink-0"><ServiceCard s={s} /></div>)}
      </Rail>
    ),
    5: (
      <Rail title="Top marcas" href="/explorar?tab=marcas">
        {brands.map((b) => <div key={b.id} className="w-44 shrink-0"><BrandTile b={b} /></div>)}
      </Rail>
    ),
    2: collabsOpen.length > 0 ? (
      <Rail title="🎉 Eventos em grupo" href="/vagas">
        {collabsOpen.map((c) => <div key={c.id} className="w-56 shrink-0"><CollabCard c={c} /></div>)}
      </Rail>
    ) : null,
    // patrocinado: no máximo 2 no feed, bem espaçados e sempre identificados
    4: ads[0] ? <SponsoredWide ad={ads[0]} /> : null,
    6: trend.length ? <div className="rounded-2xl bg-pink-soft/50 p-4"><TrendingRail items={trend} /></div> : null,
    10: ads[1] ? <SponsoredWide ad={ads[1]} /> : null,
    7: (
      <Rail title="Ofertas" href="/explorar?tab=campanhas">
        {banners.map((c) => <div key={c.id} className="w-44 shrink-0"><CampaignBanner c={c} /></div>)}
      </Rail>
    ),
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,620px)_1fr]">
      <aside className="hidden lg:block">
        <div className="sticky top-24 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center gap-3">
            <Avatar name={name} size={48} src={me.avatarUrl} />
            <div className="min-w-0"><p className="truncate font-bold">{name}</p>{tier && <Medal tier={tier} />}</div>
          </div>
          <p className="mt-3 text-sm text-mute">Seguindo {following.size} perfis</p>
          <nav className="mt-3 flex flex-col gap-1 text-sm font-semibold">
            <Link href={me.influencer ? `/influenciadores/${me.id}` : `/marcas/${me.id}`} className="rounded-lg px-2 py-1.5 hover:bg-brand-soft">Meu perfil</Link>
            <Link href="/anunciar" className="rounded-lg px-2 py-1.5 hover:bg-brand-soft">Anunciar</Link>
            <Link href="/parcerias" className="rounded-lg px-2 py-1.5 hover:bg-brand-soft">Parcerias</Link>
            <Link href="/favoritos" className="rounded-lg px-2 py-1.5 hover:bg-brand-soft">Favoritos</Link>
          </nav>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col gap-5">
        <Composer name={name} avatarUrl={me.avatarUrl} />
        <div className="lg:hidden">{Activity}</div>
        <nav className="flex gap-2" aria-label="Filtro do feed">
          <Link href="/feed" aria-current={!onlyFollowing ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-bold ${!onlyFollowing ? "bg-brand-deep text-white" : "bg-white text-ink-soft ring-1 ring-line"}`}>Para você</Link>
          <Link href="/feed?ver=seguindo" aria-current={onlyFollowing ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-bold ${onlyFollowing ? "bg-brand-deep text-white" : "bg-white text-ink-soft ring-1 ring-line"}`}>Seguindo</Link>
        </nav>
        {!posts.length && (
          <p className="rounded-2xl bg-white p-6 text-center text-mute">{onlyFollowing ? "Siga perfis para ver as publicações deles aqui." : "Nenhuma publicação ainda. Que tal ser o primeiro?"}</p>
        )}
        {posts.map((p, i) => (
          <div key={p.id} className="flex flex-col gap-5">
            <PostCard p={toPostView(p)} meId={me.id} />
            {!onlyFollowing && inserts[i]}
          </div>
        ))}
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-24 flex flex-col gap-4">
          {Activity}
          <section className="rounded-2xl border border-line bg-white p-4">
            <h2 className="font-extrabold">Quem seguir</h2>
            <ul className="mt-3 flex flex-col gap-3">
              {suggestions.map((s) => (
                <li key={s.userId} className="flex items-center gap-2">
                  <Link href={`/influenciadores/${s.userId}`}><Avatar name={s.name} size={38} src={s.avatarUrl} /></Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/influenciadores/${s.userId}`} className="block truncate text-sm font-bold hover:text-brand-deep">{s.name}</Link>
                    <p className="truncate text-xs text-mute">{s.niches.slice(0, 2).join(", ")} · a partir de {brl(s.priceFrom)}</p>
                  </div>
                  <FollowButton targetId={s.userId} initial={false} />
                </li>
              ))}
            </ul>
          </section>
          <Link href="/destaque" className="rounded-2xl bg-gradient-to-br from-hot to-pink p-4 text-white">
            <p className="font-extrabold">Apareça no topo</p>
            <p className="text-sm text-white/90">Destaque seu perfil na vitrine a partir de R$ 29.</p>
          </Link>
        </div>
      </aside>
    </div>
  );
}

function Rail({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-brand-soft/60 p-4">
      <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">{title}</h2><Link href={href} className="text-sm font-semibold text-pink">Ver mais</Link></div>
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">{children}</div>
    </section>
  );
}
