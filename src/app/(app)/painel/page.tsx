// INÍCIO = vitrine estilo cardápio (iFood) + pitadas do feed social (Figma).
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, or } from "drizzle-orm";
import { db, deals, boosts } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { processAutoReleases } from "@/lib/deals";
import { searchInfluencers } from "@/lib/search";
import { trackShown, listBrands, listCampaignBanners, listServices, networksOf, completedCounts, listNearby } from "@/lib/vitrine";
import { listOpenCollabs } from "@/lib/collabs";
import { CollabCard } from "@/components/collab-card";
import { successCases } from "@/lib/cases";
import { getFeed } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { brl, compact, visibleTiers } from "@/lib/constants";
import { Avatar, StatusPill } from "@/components/ui";
import { BrandTile, CampaignBanner, InfluencerTile, SectionHead, ServiceCard, StoreRow } from "@/components/cards";
import { SuccessCases } from "@/components/success-cases";
import { PostCard } from "@/components/post-card";
import { onboardingFor } from "@/lib/onboarding";
import { OnboardingCard } from "@/components/onboarding-card";
import { pickSponsored } from "@/lib/sponsored";
import { SponsoredTile } from "@/components/sponsored";
import { trending } from "@/lib/hype";
import { TrendingRail } from "@/components/plan-ui";
import { WhoSaved } from "@/components/who-saved";
import { openForCreator } from "@/lib/distributed";
import { DistCard } from "@/components/dist-card";
import { listOpenChallenges } from "@/lib/challenges";
import { seedProgress } from "@/lib/seed-level";
import { ChallengeCard, SeedProgress } from "@/components/seed";
import { socialAccounts } from "@/db";

export const metadata = { title: "Início" };

export default async function Inicio() {
  const me = await requireUser();
  if (me.role === "ADMIN") redirect("/admin");
  await processAutoReleases();
  const isBrand = me.role === "BRAND";
  const tier = userTier(me);
  const tiers = visibleTiers(tier);

  const [mine, banners, services, influencers, brands, cases, posts, ob] = await Promise.all([
    db.query.deals.findMany({
      where: or(eq(deals.brandId, me.id), eq(deals.influencerId, me.id)), orderBy: desc(deals.updatedAt),
      with: { influencer: true, brand: { with: { brand: true } } },
    }),
    listCampaignBanners(tier, 10),
    listServices(tier, { limit: 12, perUser: 1 }),
    searchInfluencers({}, tier, { niches: me.brand ? [me.brand.segment] : me.influencer?.niches ?? [], platforms: [], state: me.state, city: me.city, tier }, "match"),
    listBrands(tier, { limit: 12 }),
    successCases(8, tiers),
    getFeed(me, { limit: 3 }),
    onboardingFor(me),
  ]);
  // influenciador: marcas e campanhas da cidade/estado dele (para os menores, isso vem primeiro)
  const near = !isBrand ? await listNearby(tier, me.city, me.state) : null;
  const small = !isBrand && (tier === "BRONZE" || tier === "PRATA");
  const seed = !!me.influencer?.seed; // 🌱 ainda sem 3.000 numa rede principal
  const collabsOpen = !isBrand && !seed ? await listOpenCollabs(tier, 10, undefined, true) : [];
  const challengesOpen = await listOpenChallenges(10);
  const progress = seed ? seedProgress(await db.select({ platform: socialAccounts.platform, followers: socialAccounts.followers }).from(socialAccounts).where(eq(socialAccounts.userId, me.id))) : null;
  const distOpen = !isBrand ? await openForCreator(me, 10) : [];
  const nearSection = near && (near.campaigns.length > 0 || near.brands.length > 0) && (
    <section>
      <SectionHead title={`📍 Perto de você${near.scope === "cidade" && me.city ? ` em ${me.city}` : me.state ? ` em ${me.state}` : ""}`}
        sub={small ? "Comércio local é o melhor primeiro cliente: eles querem justamente quem fala com a sua região" : "Marcas da sua região procurando influenciadores"} href="/explorar?tab=campanhas" />
      {near.campaigns.length > 0 && <div className="rail">{near.campaigns.map((c) => <CampaignBanner key={c.id} c={c} />)}</div>}
      {near.brands.length > 0 && <div className="rail mt-4">{near.brands.map((b) => <BrandTile key={b.id} b={b} />)}</div>}
    </section>
  );
  const topInf = influencers.slice(0, 12);
  await trackShown([...brands, ...banners]); // destaque pago: conta aparições de marcas e campanhas
  const nets = await networksOf(topInf.map((p) => p.userId));
  const hires = await completedCounts(topInf.map((p) => p.userId), "influencer");

  const todo = mine.filter((d) =>
    (d.status === "CONTRATO_PENDENTE" && (isBrand ? !d.brandSignedAt : !d.influencerSignedAt)) ||
    (d.status === "AGUARDANDO_PAGAMENTO" && isBrand) || (d.status === "EM_EXECUCAO" && !isBrand) ||
    (d.status === "ENTREGUE" && isBrand) || d.status === "NEGOCIACAO");
  const todoText: Record<string, string> = {
    NEGOCIACAO: "Negociação aberta", CONTRATO_PENDENTE: "Falta sua assinatura", AGUARDANDO_PAGAMENTO: "Faça o depósito",
    EM_EXECUCAO: "Publique e envie a entrega", ENTREGUE: "Revise a entrega",
  };
  // patrocinados (no máx. 2 por página) e a faixa da comunidade
  const [ads, trendCreators, trendBrands] = await Promise.all([
    pickSponsored({ id: me.id, role: me.role, tier }, 2),
    trending("INFLUENCER", tier, 10),
    !isBrand ? trending("BRAND", tier, 10) : Promise.resolve([]),
  ]);
  const [activeBoost] = await db.select().from(boosts).where(and(eq(boosts.userId, me.id), gt(boosts.endsAt, new Date()))).limit(1);

  return (
    <div className="flex flex-col gap-12">
      {/* primeiros passos (conta nova): some sozinho quando tudo estiver feito */}
      {ob && <OnboardingCard data={ob} name={me.name} />}
      {progress && <SeedProgress p={progress} />}
      {/* pendências: o que está esperando você */}
      {todo.length > 0 && (
        <section aria-label="Esperando por você" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-3">
            {todo.slice(0, 6).map((d) => {
              const other = isBrand ? d.influencer.name : d.brand.brand?.companyName ?? d.brand.name;
              return (
                <li key={d.id} className="w-[min(20rem,85vw)] shrink-0">
                  <Link href={`/parcerias/${d.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:border-brand">
                    <Avatar name={other} size={40} src={isBrand ? d.influencer.avatarUrl : d.brand.avatarUrl} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{todoText[d.status]}</span>
                      <span className="block truncate text-xs text-mute">{d.title} · {other}</span>
                    </span>
                    <StatusPill status={d.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <WhoSaved me={me} />

      {(distOpen.length > 0 || collabsOpen.length > 0) && (
        <section>
          <SectionHead title="🙋 Vagas abertas para você" sub="📣 Vagas pagas (o dinheiro já está depositado) e 🎉 eventos em grupo com data marcada" href="/vagas" />
          <div className="rail">
            {distOpen.map((c) => <DistCard key={c.id} c={c} />)}
            {collabsOpen.map((c) => <CollabCard key={c.id} c={c} />)}
          </div>
        </section>
      )}
      {/* 🏆 desafios abertos: qualquer criador participa (inclusive Sementes); a marca lança o dela */}
      {!isBrand && challengesOpen.length > 0 && (
        <section>
          <SectionHead title="🏆 Desafios das marcas" sub="Sem contrato: poste, envie o link e concorra aos destaques e prêmios" href="/desafios" />
          <div className="rail">{challengesOpen.map((r) => <ChallengeCard key={r.c.id} c={{ ...r.c, company: r.company, brandAvatar: r.brandAvatar, entries: r.entries }} />)}</div>
        </section>
      )}
      {isBrand && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="brand-growth">
          <Link href="/desafios/novo" className="rounded-[20px] border border-line bg-white p-4 hover:ring-2 hover:ring-brand"><b className="display block text-lg">🏆 Lançar um desafio</b><span className="text-sm text-mute">Criadores de todos os tamanhos postam sobre a sua marca. Sem contrato e sem custo; você escolhe os destaques.</span></Link>
          <Link href="/afiliados" className="rounded-[20px] border border-line bg-white p-4 hover:ring-2 hover:ring-brand"><b className="display block text-lg">🔗 Programa de afiliados</b><span className="text-sm text-mute">Cada criador divulga o próprio cupom. Você só paga comissão quando vende.</span></Link>
        </div>
      )}
      {isBrand && (
        <Link href="/vagas" className="flex flex-wrap items-center gap-4 rounded-[24px] bg-gradient-to-r from-violet via-pink to-hot p-5 text-white" data-testid="vagas-banner">
          <span className="text-4xl" aria-hidden>👥</span>
          <span className="min-w-0 flex-1"><b className="display block text-xl">Campanha com várias vagas</b><span className="text-sm text-white/90">🎉 Evento em grupo com data marcada, ou 📣 divulgação em escala com dezenas de criadores. Escolha pela intenção.</span></span>
          <span className="btn btn-white">Escolher</span>
        </Link>
      )}

      {small && nearSection}

      {/* banners de campanhas (os "quadrados promocionais") */}
      <section>
        <SectionHead title={isBrand ? "Campanhas em alta" : "Ofertas para você"} sub={isBrand ? "O que marcas do seu nível estão pagando agora" : "Marcas do seu nível procurando influenciadores"} href="/explorar?tab=campanhas" />
        <div className="rail">
          {banners.map((c) => <CampaignBanner key={c.id} c={c} />)}
        </div>
      </section>

      {!small && nearSection}

      {/* serviços: o "cardápio" */}
      <section>
        <SectionHead title="Serviços em alta" sub="Divulgações prontas para contratar, com preço e prazo" href="/explorar?tab=servicos" />
        <div className="rail">
          {services.map((s, i) => [<ServiceCard key={s.id} s={s} />, i === 2 && ads[0] ? <SponsoredTile key="ad0" ad={ads[0]} /> : null])}
          {services.length < 3 && ads[0] && <SponsoredTile ad={ads[0]} />}
        </div>
      </section>

      <TrendingRail items={trendCreators} title={isBrand ? "🔥 Criadores em alta pela comunidade" : "🔥 Criadores em alta"} />
      {trendBrands.length > 0 && <TrendingRail items={trendBrands} title="🔥 Marcas queridinhas da comunidade" />}

      {/* Top influ (Figma) */}
      <section>
        <SectionHead title="Top influ" sub={`Os mais compatíveis ${isBrand ? "com a sua marca" : "com você"}`} href="/explorar?tab=influenciadores" />
        <div className="rail">
          {topInf.slice(0, 8).map((p) => (
            <InfluencerTile key={p.id} p={{ ...p, coverUrl: null, networks: nets.get(p.userId) ?? [] }} />
          ))}
        </div>
      </section>

      {/* lista estilo "lojas" do iFood */}
      <section>
        <SectionHead title={isBrand ? "Influenciadores para a sua marca" : "Influenciadores do seu nível"} href="/explorar?tab=influenciadores" cta="Ver todos" />
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
          {topInf.slice(0, 9).map((p, i) => {
            const n = hires.get(p.userId) ?? 0;
            return (
              <StoreRow key={p.id} href={`/influenciadores/${p.userId}${p.boostId ? `?d=${p.boostId}` : ""}`} name={p.name} avatarUrl={p.avatarUrl}
                badge={p.boostId ? { label: "Destaque", kind: "star" } : n >= 2 ? { label: "Mais contratado", kind: "hot" } : !p.reviewsCount ? { label: "Novo", kind: "new" } : i < 2 ? { label: `${p.score}% compatível`, kind: "new" } : null}
                meta={`${p.niches.slice(0, 2).join(", ")} • ${p.city}/${p.state} • ${compact(p.followers)} seguidores`}
                perks={[{ label: `A partir de ${brl(p.priceFrom)}`, green: true }, { label: `${p.engagementRate.toFixed(1)}% engajamento` }]}
                rating={p.rating} count={p.reviewsCount} />
            );
          })}
        </div>
      </section>

      {/* Top marcas (Figma) */}
      <section>
        <SectionHead title="Top marcas" sub="Marcas do seu nível com campanhas na Influ" href="/explorar?tab=marcas" />
        <div className="rail">
          {brands.map((b, i) => [<BrandTile key={b.id} b={b} />, i === 3 && ads[1] ? <SponsoredTile key="ad1" ad={ads[1]} /> : null])}
        </div>
      </section>

      <SuccessCases items={cases} />

      {/* um gostinho do feed social */}
      {posts.length > 0 && (
        <section>
          <SectionHead title="No feed agora" sub="Publicações de influenciadores e marcas" href="/feed" cta="Abrir o feed" />
          <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((p) => <PostCard key={p.id} p={toPostView(p)} meId={me.id} />)}
          </div>
        </section>
      )}

      <Link href="/destaque" className={`flex flex-wrap items-center gap-4 rounded-3xl p-6 ${activeBoost ? "bg-jade-soft" : "bg-gradient-to-r from-brand to-[#0a8fb0] text-white"}`}>
        <div className="flex-1">
          <p className="display text-xl font-extrabold">{activeBoost ? `Você está em destaque até ${activeBoost.endsAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : isBrand ? "Receba candidaturas mais rápido" : "Seja encontrado primeiro pelas marcas"}</p>
          <p className={activeBoost ? "text-sm text-ink-soft" : "text-sm text-white/85"}>
            {activeBoost ? `${activeBoost.impressions} aparições e ${activeBoost.clicks} cliques até agora.` : "Apareça no topo da vitrine do seu nível. A partir de R$ 29."}
          </p>
        </div>
        <span className={`btn ${activeBoost ? "" : "btn-hot"}`}>{activeBoost ? "Ver resultados" : "Ver planos"}</span>
      </Link>
    </div>
  );
}
