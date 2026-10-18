// PERFIL DA MARCA — o "mídia kit" do lado de quem contrata.
// O criador quer saber, antes de aceitar: essa marca paga? aprova rápido? briga? volta a contratar?
// Por isso o destaque é o painel "Comprovado na Influ" (números da plataforma, não autodeclarados).
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db, users, brandProfiles, portfolioItems } from "@/db";
import { requireUser } from "@/lib/auth";
import { isBlocked } from "@/lib/account-status";
import { isLive } from "@/lib/visible";
import { isPro } from "@/lib/plans";
import { hypeStatus } from "@/lib/hype";
import { listProducts } from "@/lib/products";
import { ProductGrid } from "@/components/product-grid";
import { ProBadge, HypeButton } from "@/components/plan-ui";
import { activeBoosts, recordClick } from "@/lib/boosts";
import { reviewSummary } from "@/lib/reviews";
import { favoriteIds } from "@/lib/search";
import { getFeed, followersCount, followingIds } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { brandProof, brandCreators } from "@/lib/proof";
import { listOpenCollabs } from "@/lib/collabs";
import { brl, canInteract, compact, TIER_INFO } from "@/lib/constants";
import { Avatar, Medal, BoostTag } from "@/components/ui";
import { CampaignBanner, Stars } from "@/components/cards";
import { SocialList, Portfolio, ReviewsBlock } from "@/components/profile-parts";
import { FavoriteButton } from "@/components/favorite-button";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { CollabCard } from "@/components/collab-card";

const days = (n: number) => (n < 1 ? "menos de 1 dia" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dia${n >= 2 ? "s" : ""}`);

export default async function BrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const { id } = await params;
  const { d: boostId } = await searchParams;
  const me = await requireUser();
  const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { brand: { with: { campaigns: true } } } });
  if (!u?.brand || (isBlocked(u) && me.role !== "ADMIN")) notFound();
  const b = u.brand;
  if (me.id !== u.id) {
    await recordClick(boostId);
    await db.update(brandProfiles).set({ profileViews: sql`${brandProfiles.profileViews} + 1` }).where(eq(brandProfiles.id, b.id));
  }
  const [summary, cases, boostedCampaigns, boostedProfiles, favs, posts, nFollowers, following, proof, creators, collabs] = await Promise.all([
    reviewSummary(u.id, "BRAND"),
    db.select().from(portfolioItems).where(eq(portfolioItems.userId, u.id)).orderBy(desc(portfolioItems.createdAt)),
    activeBoosts("CAMPANHA"),
    activeBoosts("PERFIL"),
    favoriteIds(me.id),
    getFeed(me, { authorId: u.id, limit: 6 }),
    followersCount(u.id),
    followingIds(me.id),
    brandProof(u.id),
    brandCreators(u.id, 8),
    listOpenCollabs(null, 6, u.id),
  ]);
  const open = b.campaigns.filter(isLive);
  const [hype, products] = await Promise.all([hypeStatus(me, u.id), listProducts(b.id, true)]);
  const mine = me.id === u.id;
  const isInfluencer = me.role === "INFLUENCER" && me.influencer;
  const allowed = !isInfluencer || canInteract(b.tier, me.influencer!.tier);

  const proofRows: [string, string, string][] = [
    proof.done > 0 && ["Parcerias concluídas", String(proof.done), proof.creators > 1 ? `com ${proof.creators} criadores diferentes` : "pagamento liberado pela Influ"],
    proof.invested > 0 && ["Investido em criadores", brl(proof.invested).replace(",00", ""), proof.barter ? `inclui ${proof.barter} permuta${proof.barter > 1 ? "s" : ""}` : "pago via Influ, com garantia"],
    proof.approveDays !== null && ["Aprova a entrega em", days(proof.approveDays), "média entre a entrega e a liberação"],
    proof.noDisputeRate !== null && ["Parcerias sem disputa", `${proof.noDisputeRate}%`, "das que tiveram pagamento"],
    proof.repeatCreators > 0 && ["Criadores recontratados", String(proof.repeatCreators), "voltou a chamar quem gostou"],
    proof.reach > 0 && ["Alcance gerado", compact(proof.reach), "somando os resultados com print"],
  ].filter(Boolean) as [string, string, string][];

  const sections = [
    ["sobre", "Sobre", null], ["campanhas", "Campanhas", open.length + collabs.length],
    ...(products.length ? [["produtos", "Produtos", products.length] as const] : []), ["criadores", "Criadores", creators.length],
    ["cases", "Cases", cases.length], ["avaliacoes", "Avaliações", summary.list.length], ["publicacoes", "Publicações", posts.length],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      {/* ===== capa ===== */}
      <section className={`tierline-${b.tier} relative overflow-hidden rounded-[28px]`}>
        <div className="absolute inset-0" aria-hidden
          style={u.coverUrl ? undefined : { background: "radial-gradient(120% 140% at 100% 0%, var(--tier) 0%, color-mix(in srgb, var(--tier) 40%, #0b3b40) 55%, #061a1d 100%)" }}>
          {u.coverUrl && <img src={u.coverUrl} alt="" className="size-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-[#061a1d]/90 via-[#061a1d]/35 to-transparent" />
        </div>
        <div className="relative flex min-h-[300px] flex-col justify-end gap-5 p-5 text-white sm:min-h-[340px] sm:p-8 md:flex-row md:items-end">
          {/* marca = logo: quadrado arredondado, não círculo */}
          <div className="shrink-0 self-start rounded-[30px] p-1 md:self-auto" style={{ background: "conic-gradient(from 200deg, #00d2c6, #7c3aed, #f2295b, #ffb800, #00d2c6)" }}>
            <div className="overflow-hidden rounded-[26px] bg-[#061a1d] p-1 [&_*]:!rounded-[22px]"><Avatar name={b.companyName} src={u.avatarUrl} size={128} /></div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Medal tier={b.tier} />
              {isPro(u) && <ProBadge brand light />}
              {boostedProfiles.has(u.id) && <BoostTag />}
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold ring-1 ring-white/30">Marca</span>
            </div>
            <h1 className="mt-2 text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">{b.companyName}</h1>
            <p className="mt-1 capitalize text-white/85">{b.segment} — {u.city}/{u.state}</p>
            <div className="mt-3"><SocialList links={{ ...(b.website ? { SITE: b.website } : {}), ...b.socialLinks }} /></div>
          </div>
          <div className="flex shrink-0 items-center gap-1 self-start rounded-2xl bg-white p-1.5 text-ink shadow-lg md:self-end">
            {(hype.can || hype.count > 0) && <HypeButton targetId={u.id} initial={hype} />}
            {!mine && me.role !== "ADMIN" && <FavoriteButton targetUserId={u.id} initial={favs.has(u.id)} />}
            {!mine && <FollowButton targetId={u.id} initial={following.has(u.id)} big />}
            {mine && <Link href="/perfil" className="btn btn-sm">Editar perfil</Link>}
          </div>
        </div>
      </section>

      {/* ===== navegação das seções ===== */}
      <nav aria-label="Seções do perfil" className="sticky top-16 z-20 -mx-4 mt-4 overflow-x-auto bg-bg/95 px-4 py-2 backdrop-blur lg:top-[72px]">
        <ul className="flex gap-1">
          {sections.map(([sid, label, n]) => (
            <li key={sid}><a href={`#${sid}`} className="block whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
              {label}{n ? <span className="ml-1 text-mute">{n}</span> : null}</a></li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ===== lateral ===== */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-[130px] lg:col-start-2 lg:row-start-1 lg:self-start">
          <section className="rounded-[24px] bg-white p-5 shadow-[0_10px_40px_-20px_rgba(16,39,43,.35)] ring-1 ring-line">
            <p className="text-sm text-mute">Oportunidades abertas</p>
            <p className="display text-[2.2rem] font-extrabold leading-none text-hot">{open.length + collabs.length}</p>
            <p className="mt-1 text-sm text-ink-soft">{open.length} campanha{open.length === 1 ? "" : "s"} · {collabs.length} collab{collabs.length === 1 ? "" : "s"} em grupo</p>
            <div className="mt-2 flex items-center gap-2"><Stars rating={b.rating} count={b.reviewsCount} /></div>
            {isInfluencer && allowed && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href="#campanhas" className="btn btn-hot">Ver vagas</a>
                <Link href={`/parcerias/nova?com=${u.id}`} className="btn btn-ghost">Propor</Link>
              </div>
            )}
            {isInfluencer && !allowed && <p className="mt-3 rounded-xl bg-alert-soft p-3 text-sm text-alert">Você é {TIER_INFO[me.influencer!.tier].label} e esta marca é {TIER_INFO[b.tier].label}. A Influ conecta níveis iguais ou vizinhos.</p>}
            <p className="mt-3 border-t border-line pt-3 text-xs text-mute">Nível {TIER_INFO[b.tier].label}: {TIER_INFO[b.tier].brand}</p>
          </section>

          <section className="overflow-hidden rounded-[24px] bg-[#061a1d] text-white">
            <div className="flex items-center gap-3 px-5 pt-5">
              <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-brand to-violet text-lg" aria-hidden>✓</span>
              <div><h2 className="font-extrabold leading-tight">Comprovado na Influ</h2><p className="text-xs text-white/65">Registrado pela plataforma, não informado pela marca</p></div>
            </div>
            {proofRows.length ? (
              <dl className="mt-3 divide-y divide-white/10 px-5 pb-4">
                {proofRows.map(([label, value, how]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3 py-2.5">
                    <dt className="min-w-0"><span className="block text-sm font-semibold">{label}</span><span className="block text-[.72rem] text-white/55">{how}</span></dt>
                    <dd className="display shrink-0 text-xl font-extrabold text-[#7CFFE6]">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="px-5 pb-5 pt-3 text-sm text-white/75">{b.companyName} ainda não concluiu parcerias na Influ. Mesmo assim, o pagamento fica guardado pela Influ antes de você começar.</p>}
          </section>

          <section className="rounded-[24px] bg-white p-5 ring-1 ring-line text-sm">
            <h2 className="font-extrabold">Na Influ</h2>
            <p className="mt-2"><b>{nFollowers}</b> seguidores · <b>{b.profileViews}</b> visitas ao perfil</p>
            <p className="mt-2 text-mute">Toda parceria com marca é paga antes, fica guardada pela Influ e só é liberada quando a entrega é aprovada.</p>
          </section>
        </aside>

        {/* ===== principal ===== */}
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1">
          <section id="sobre" className="scroll-mt-36">
            <p className="max-w-[62ch] text-[1.12rem] leading-relaxed text-ink-soft">{b.description}</p>
            {b.lookingFor && (
              <div className="mt-4 rounded-2xl border-l-4 border-brand bg-brand-soft p-4">
                <h2 className="text-sm font-bold text-brand-deep">Que criador a {b.companyName} procura</h2>
                <p className="mt-1 text-ink-soft">{b.lookingFor}</p>
              </div>
            )}
          </section>

          <section id="campanhas" className="scroll-mt-36">
            <h2 className="text-[1.6rem] font-extrabold">Campanhas abertas</h2>
            {open.length ? (
              <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {open.map((c) => <li key={c.id}><CampaignBanner c={{ ...c, company: b.companyName, brandAvatar: u.avatarUrl, boostId: boostedCampaigns.get(c.id) ?? null }} /></li>)}
              </ul>
            ) : <p className="mt-3 rounded-2xl bg-white p-5 text-mute ring-1 ring-line">Nenhuma campanha aberta no momento. Siga a marca para saber quando abrir.</p>}
            {collabs.length > 0 && (
              <>
                <h3 className="mt-6 text-lg font-extrabold">Collabs em grupo</h3>
                <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">{collabs.map((c) => <li key={c.id}><CollabCard c={c} /></li>)}</ul>
              </>
            )}
          </section>

          {products.length > 0 && (
            <section id="produtos" className="scroll-mt-36" data-testid="brand-products">
              <h2 className="text-[1.6rem] font-extrabold">Produtos da marca</h2>
              <p className="text-sm text-mute">O que a marca costuma divulgar ou oferecer em permuta.</p>
              <ProductGrid items={products.slice(0, 12)} />
            </section>
          )}

          <section id="criadores" className="scroll-mt-36">
            <h2 className="text-[1.6rem] font-extrabold">Criadores que já trabalharam com a marca</h2>
            <p className="text-sm text-mute">Só aparecem os que concordaram em mostrar a parceria.</p>
            {creators.length ? (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {creators.map((c) => (
                  <li key={c.id}>
                    <Link href={`/influenciadores/${c.id}`} className="flex flex-col items-center gap-2 rounded-[20px] bg-white p-4 text-center ring-1 ring-line hover:ring-brand">
                      <Avatar name={c.name} src={c.avatar} size={56} />
                      <span className="line-clamp-1 text-sm font-bold">{c.name}</span>
                      <span className="text-xs text-mute">{c.n} parceria{c.n > 1 ? "s" : ""}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 rounded-2xl bg-white p-5 text-mute ring-1 ring-line">Os criadores aparecem aqui depois das primeiras parcerias concluídas.</p>}
          </section>

          <section id="cases" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">Cases</h2>
            <Portfolio items={cases} empty="A marca ainda não publicou cases." />
          </section>

          <section id="avaliacoes" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">O que os criadores dizem</h2>
            <ReviewsBlock list={summary.list} criteria={summary.criteria} empty="As avaliações aparecem depois das primeiras parcerias concluídas." />
          </section>

          <section id="publicacoes" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">Publicações na Influ</h2>
            {posts.length ? (
              <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">{posts.map((x) => <PostCard key={x.id} p={toPostView(x)} meId={me.id} />)}</div>
            ) : <p className="text-mute">Ainda sem publicações no feed.</p>}
          </section>

          {mine && <p className="text-sm text-mute">{b.profileViews} visitas ao seu perfil. <Link href="/destaque" className="font-semibold text-pink underline">Destacar marca ou campanha</Link></p>}
        </div>
      </div>
    </div>
  );
}
