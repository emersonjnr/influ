// PERFIL DO INFLUENCIADOR — um "mídia kit vivo".
// A ideia: separar o que o criador DECLAROU (seguidores, público) do que a Influ
// COMPROVOU (entregas, alcance com print, vendas por cupom). É isso que a marca quer ver.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { db, users, influencerProfiles, portfolioItems, socialAccounts } from "@/db";
import { requireUser } from "@/lib/auth";
import { isBlocked } from "@/lib/account-status";
import { isMinor, awaitingGuardian } from "@/lib/minors";
import { explainMatch, aiEnabled } from "@/lib/ai";
import { audienceSourceLabel } from "@/lib/audience";
import { matchScore } from "@/lib/match";
import { recordClick, activeBoosts } from "@/lib/boosts";
import { reviewSummary } from "@/lib/reviews";
import { favoriteIds } from "@/lib/search";
import { getFeed, followersCount, followingIds } from "@/lib/social";
import { toPostView } from "@/lib/post-view";
import { influencerProof, influencerCases } from "@/lib/proof";
import { audienceWord, canInteract, compact, dateBR, formatDuration, formatHours, brl, PLATFORM_LABEL, TIER_INFO } from "@/lib/constants";
import { Avatar, Medal, MatchRing, BoostTag } from "@/components/ui";
import { SeedBadge } from "@/components/seed";
import { highlights } from "@/lib/challenges";
import { GenCover, PlatformIcon, Stars } from "@/components/cards";
import { Portfolio, ReviewsBlock } from "@/components/profile-parts";
import { FavoriteButton } from "@/components/favorite-button";
import { FollowButton } from "@/components/follow-button";
import { PostCard } from "@/components/post-card";
import { AgeDonut, NetworkBars } from "@/components/stats";
import { membershipOf } from "@/lib/agency";
import { ActionForm, SubmitButton } from "@/components/forms";
import { peerInviteAction } from "@/app/actions";
import { planLimits, isPro } from "@/lib/plans";
import { ProBadge, HypeButton } from "@/components/plan-ui";
import { hypeStatus } from "@/lib/hype";

export default async function InfluencerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ d?: string }> }) {
  const { id } = await params;
  const { d: boostId } = await searchParams;
  const me = await requireUser();
  const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { influencer: { with: { offers: true } } } });
  if (!u?.influencer || ((isBlocked(u) || (awaitingGuardian(u) && me.id !== u.id)) && me.role !== "ADMIN")) notFound();
  const p = u.influencer;
  const stars = await highlights(u.id);

  // métricas: visitas ao perfil e cliques vindos do destaque pago
  if (me.id !== u.id) {
    await db.update(influencerProfiles).set({ profileViews: sql`${influencerProfiles.profileViews} + 1` }).where(eq(influencerProfiles.id, p.id));
    await recordClick(boostId);
  }

  const [summary, portfolio, boosted, accounts, favs, posts, nFollowers, following, proof, cases, agency] = await Promise.all([
    reviewSummary(u.id, "INFLUENCER"),
    db.select().from(portfolioItems).where(eq(portfolioItems.userId, u.id)).orderBy(desc(portfolioItems.createdAt)),
    activeBoosts("PERFIL"),
    db.select().from(socialAccounts).where(eq(socialAccounts.userId, u.id)).orderBy(desc(socialAccounts.followers)),
    favoriteIds(me.id),
    getFeed(me, { authorId: u.id, limit: 6 }),
    followersCount(u.id),
    followingIds(me.id),
    influencerProof(u.id),
    influencerCases(u.id, 6),
    membershipOf(u.id),
  ]);
  const services = p.offers.filter((o) => o.active).sort((a, b) => a.price - b.price);
  const cheapest = services[0]?.price ?? p.priceFrom;

  const isBrand = me.role === "BRAND" && me.brand;
  // o público COMPLETO é recurso do plano Marca Pro (o próprio criador, agência e admin sempre veem)
  const fullAudience = me.id === u.id || planLimits(me).fullAudience;
  const topAge = Object.entries(p.audienceAges ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  const hype = await hypeStatus(me, u.id);
  const allowed = !isBrand || (canInteract(me.brand!.tier, p.tier) && !p.seed); // 🌱 Semente ainda não fecha parceria paga
  const score = isBrand
    ? matchScore({ niches: [me.brand!.segment], platforms: [], state: me.state, city: me.city, tier: me.brand!.tier },
        { ...p, city: u.city, state: u.state, price: p.priceFrom })
    : null;
  const mine = me.id === u.id;
  const firstName = u.name.split(" ")[0];

  // o que a Influ comprovou (só aparece o que existe; perfil novo mostra um convite em vez de zeros)
  const proofRows: [string, string, string][] = [
    proof.done > 0 && ["Parcerias concluídas", String(proof.done), proof.brands > 1 ? `com ${proof.brands} marcas diferentes` : "pagamento liberado pela Influ"],
    proof.onTimeRate !== null && ["Entregas no prazo", `${proof.onTimeRate}%`, "data da entrega × prazo do contrato"],
    proof.responseRate !== null && ["Responde propostas", `${proof.responseRate}%`, "das marcas que chamaram"],
    proof.results > 0 && ["Alcance médio por publi", compact(proof.avgReach), `${proof.results} resultado${proof.results > 1 ? "s" : ""} com print`],
    proof.sales > 0 && ["Vendas com o cupom", brl(proof.sales), `${proof.salesCount} compras registradas pelas marcas`],
    proof.repeatBrands > 0 && ["Marcas que voltaram", String(proof.repeatBrands), "contrataram de novo"],
    accounts.some((a) => a.verified) && ["Seguidores verificados", compact(accounts.filter((a) => a.verified).reduce((s, a) => s + a.followers, 0)),
      `confirmados direto no ${accounts.filter((a) => a.verified).map((a) => PLATFORM_LABEL[a.platform]).join(", ")}`],
  ].filter(Boolean) as [string, string, string][];

  const sections = [
    ["servicos", "Serviços", services.length], ["resultados", "Resultados", cases.length], ["publico", "Público", null],
    ["portfolio", "Portfólio", portfolio.length], ["avaliacoes", "Avaliações", summary.list.length], ["publicacoes", "Publicações", posts.length],
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      {/* ===== capa ===== */}
      <section className={`tierline-${p.tier} relative overflow-hidden rounded-[28px]`}>
        <div className="absolute inset-0" aria-hidden
          style={u.coverUrl ? undefined : { background: "radial-gradient(120% 140% at 0% 0%, var(--tier) 0%, color-mix(in srgb, var(--tier) 40%, #2a0f4a) 55%, #14061f 100%)" }}>
          {u.coverUrl && <img src={u.coverUrl} alt="" className="size-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-[#14061f]/90 via-[#14061f]/35 to-transparent" />
        </div>
        <div className="relative flex min-h-[300px] flex-col justify-end gap-5 p-5 text-white sm:min-h-[340px] sm:p-8 md:flex-row md:items-end">
          <div className="shrink-0 self-start rounded-full p-1 md:self-auto" style={{ background: "conic-gradient(from 200deg, #00d2c6, #7c3aed, #f2295b, #ffb800, #00d2c6)" }}>
            <div className="rounded-full bg-[#14061f] p-1"><Avatar name={u.name} src={u.avatarUrl} size={128} /></div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Medal tier={p.tier} />
              {p.seed && <SeedBadge />}
              {stars > 0 && <span className="rounded-full bg-ouro-soft px-2 py-0.5 text-xs font-bold text-ouro" title="Destaques em desafios das marcas">🏆 {stars} destaque(s) em desafios</span>}
              {isPro(u) && <ProBadge light />}
              {boosted.has(u.id) && <BoostTag />}
              {isMinor(u) && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold ring-1 ring-white/30" title="Contratos também assinados pelo responsável legal">🛡️ Menor de idade · autorizado pelo responsável</span>}
              {agency?.status === "ATIVO" && (
                <Link href={`/agencias/${agency.agencyId}`} className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold ring-1 ring-white/30 hover:bg-white/25">🏢 Gerenciado por {agency.agencyName}</Link>
              )}
            </div>
            <h1 className="mt-2 text-[2.4rem] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[3.4rem]">{u.name}</h1>
            <p className="mt-1 text-white/85">{p.handle} — {u.city}/{u.state}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {p.niches.map((n) => <li key={n} className="rounded-full bg-white/12 px-3 py-0.5 text-sm font-semibold capitalize ring-1 ring-white/25">{n}</li>)}
            </ul>
          </div>
          <div className="flex shrink-0 items-center gap-1 self-start rounded-2xl bg-white p-1.5 text-ink shadow-lg md:self-end">
            {(hype.can || hype.count > 0) && <HypeButton targetId={u.id} initial={hype} />}
            {!mine && me.role !== "ADMIN" && <FavoriteButton targetUserId={u.id} initial={favs.has(u.id)} />}
            {!mine && <FollowButton targetId={u.id} initial={following.has(u.id)} big />}
            {mine && <Link href="/perfil" className="btn btn-sm">Editar perfil</Link>}
          </div>
        </div>
      </section>

      {/* convite de collab entre criadores (o chat só abre se o outro aceitar) */}
      {me.role === "INFLUENCER" && !mine && !isMinor(me) && !isMinor(u) && me.influencer && canInteract(me.influencer.tier, p.tier) && (
        <details className="mt-4 rounded-2xl border border-pink/30 bg-pink-soft/50 p-3" data-testid="peer-invite">
          <summary className="cursor-pointer font-bold text-pink">🤝 Convidar para collab</summary>
          <ActionForm action={peerInviteAction} hidden={{ toId: u.id }} className="mt-3 flex flex-col gap-2">
            <label className="field"><span>Qual é a ideia?</span>
              <textarea name="topic" className="input" rows={3} maxLength={300} required placeholder="Ex.: Reels juntos de receitas rápidas, um no perfil de cada, em novembro." /></label>
            <p className="text-xs text-mute">{u.name.split(" ")[0]} recebe o convite e decide se abre a conversa. Contatos externos são ocultados.</p>
            <SubmitButton className="btn btn-hot self-start" pending="Enviando…">Enviar convite</SubmitButton>
          </ActionForm>
        </details>
      )}

      {/* ===== navegação das seções ===== */}
      <nav aria-label="Seções do perfil" className="sticky top-16 z-20 -mx-4 mt-4 overflow-x-auto bg-bg/95 px-4 py-2 backdrop-blur lg:top-[72px]">
        <ul className="flex gap-1">
          {sections.map(([id, label, n]) => (
            <li key={id}><a href={`#${id}`} className="block whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold text-ink-soft hover:bg-white hover:text-ink">
              {label}{n ? <span className="ml-1 text-mute">{n}</span> : null}</a></li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* ===== coluna lateral: contratar + comprovado (no celular, vem primeiro) ===== */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-[130px] lg:col-start-2 lg:row-start-1 lg:self-start">
          <section className="rounded-[24px] bg-white p-5 shadow-[0_10px_40px_-20px_rgba(16,39,43,.35)] ring-1 ring-line">
            <p className="text-sm text-mute">Serviços a partir de</p>
            <p className="display text-[2.2rem] font-extrabold leading-none text-hot">{brl(cheapest)}</p>
            <div className="mt-2 flex items-center gap-2"><Stars rating={p.rating} count={p.reviewsCount} /></div>
            {score !== null && allowed && <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft"><MatchRing score={score} />compatível com a {me.brand!.companyName}</p>}
            {isBrand && allowed && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href="#servicos" className="btn btn-hot">Contratar</a>
                <Link href={`/parcerias/nova?com=${u.id}`} className="btn btn-ghost">Propor</Link>
              </div>
            )}
            {!allowed && (p.seed
              ? <p className="mt-3 rounded-xl bg-jade-soft p-3 text-sm text-jade" data-testid="profile-seed">🌱 Criador no nível Semente: ainda não fecha parcerias pagas. Você pode convidá-lo para um <Link href="/desafios/novo" className="font-semibold underline">desafio</Link> ou para o seu <Link href="/afiliados" className="font-semibold underline">programa de afiliados</Link>.</p>
              : <p className="mt-3 rounded-xl bg-alert-soft p-3 text-sm text-alert">Sua marca é {TIER_INFO[me.brand!.tier].label} e este perfil é {TIER_INFO[p.tier].label}. A Influ conecta níveis iguais ou vizinhos.</p>)}
          </section>

          {/* o elemento que só a Influ tem */}
          <section className="overflow-hidden rounded-[24px] bg-[#14061f] text-white">
            <div className="flex items-center gap-3 px-5 pt-5">
              <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-brand to-violet text-lg" aria-hidden>✓</span>
              <div><h2 className="font-extrabold leading-tight">Comprovado na Influ</h2><p className="text-xs text-white/65">Registrado pela plataforma, não informado pelo criador</p></div>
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
            ) : <p className="px-5 pb-5 pt-3 text-sm text-white/75">{firstName} ainda não concluiu parcerias na Influ. Os números comprovados aparecem aqui depois da primeira entrega.</p>}
          </section>

          {/* declarado pelo criador */}
          <section className="rounded-[24px] bg-white p-5 ring-1 ring-line">
            <h2 className="font-extrabold">Redes</h2>
            <p className="text-xs text-mute">{accounts.some((a) => a.verified) ? "✓ = conectado à rede (número confirmado); o resto foi informado pelo criador" : "Informado pelo criador"}</p>
            <ul className="mt-3 flex flex-col gap-2">
              {accounts.map((a) => (
                <li key={a.id}>
                  <a href={a.url ?? "#"} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-bg">
                    <PlatformIcon p={a.platform} size={28} />
                    <span className="flex-1 text-sm font-semibold">{PLATFORM_LABEL[a.platform]}{a.verified && <span className="ml-1 text-xs font-bold text-jade" title="Número confirmado pela própria rede">✓ verificado</span>}{!a.verified && a.proofStatus === "APROVADO" && <span className="ml-1 text-xs font-bold text-jade" title="Print do perfil conferido pela equipe da Influ">✓ conferido</span>}</span>
                    <span className="text-sm"><b>{compact(a.followers)}</b> <span className="text-mute">{audienceWord(a.platform, a.followers)}</span></span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-sm"><b>{compact(p.followers)}</b> de público somando as redes, <b>{p.engagementRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b> de engajamento, <b>{nFollowers}</b> seguindo na Influ.</p>
          </section>
        </aside>

        {/* ===== coluna principal ===== */}
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1">
          <section>
            <p className="max-w-[62ch] text-[1.12rem] leading-relaxed text-ink-soft">{p.bio}</p>
            {isBrand && allowed && aiEnabled() && (
              <div className="mt-4 rounded-2xl border-l-4 border-violet bg-violet-soft p-4">
                <h2 className="text-sm font-bold text-violet">Por que combina com a {me.brand!.companyName}</h2>
                <Suspense fallback={<p className="mt-1 text-sm text-mute">Analisando os dois perfis…</p>}>
                  <MatchExplanation brand={`${me.brand!.companyName} (${me.brand!.segment}), ${me.city}/${me.state}: ${me.brand!.description}`}
                    influencer={`${u.name} ${p.handle}, ${u.city}/${u.state}, ${p.followers} seguidores, engajamento ${p.engagementRate}%, nichos ${p.niches.join(", ")}, redes ${p.platforms.join(", ")}. Bio: ${p.bio}`} />
                </Suspense>
              </div>
            )}
          </section>

          {/* cardápio de serviços, em lista (como um cardápio de verdade) */}
          <section id="servicos" className="scroll-mt-36">
            <h2 className="text-[1.6rem] font-extrabold">Cardápio de serviços</h2>
            {services.length ? (
              <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[24px] bg-white ring-1 ring-line">
                {services.map((s) => (
                  <li key={s.id}>
                    <Link href={`/servicos/${s.id}`} className="group flex gap-4 p-4 hover:bg-brand-soft/50">
                      <div className="w-24 shrink-0 sm:w-36">
                        {s.imageUrl ? <img src={s.imageUrl} alt="" className="aspect-[4/3] w-full rounded-[14px] object-cover" />
                          : <GenCover seed={s.id} title={s.format} platform={s.platform} />}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="font-bold leading-snug group-hover:text-brand-deep">{s.title}</span>
                        <span className="display text-base font-extrabold text-hot sm:hidden">{brl(s.price)}</span>
                        <span className="mt-0.5 line-clamp-2 hidden text-sm text-mute sm:block">{s.description}</span>
                        <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-ink-soft">
                          <span className="inline-flex items-center gap-1"><PlatformIcon p={s.platform} size={14} />{s.format}{s.durationSec ? ` de ${formatDuration(s.durationSec)}` : ""}</span>
                          <span>publica em {s.deliveryHours ? formatHours(s.deliveryHours) : `${s.deliveryDays} dias`}</span>
                          {s.addons.length > 0 && <span className="text-violet">+{s.addons.length} extra{s.addons.length > 1 ? "s" : ""}</span>}
                        </span>
                      </div>
                      <span className="display hidden self-center text-lg font-extrabold text-hot sm:block">{brl(s.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-mute">Nenhum serviço cadastrado ainda.{isBrand && allowed && <> Você pode <Link href={`/parcerias/nova?com=${u.id}`} className="font-semibold text-brand-deep underline">mandar uma proposta</Link>.</>}</p>}
          </section>

          {/* resultados de trabalhos concluídos */}
          <section id="resultados" className="scroll-mt-36">
            <h2 className="text-[1.6rem] font-extrabold">Resultados</h2>
            <p className="text-sm text-mute">Trabalhos concluídos na Influ, com os números enviados depois da publicação.</p>
            {cases.length ? (
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {cases.map((c) => (
                  <li key={c.id} className="flex flex-col rounded-[20px] bg-white p-4 ring-1 ring-line">
                    <div className="flex items-center gap-2">
                      {c.showcase ? <Avatar name={c.company} src={c.brandAvatar} size={32} /> : <span className="grid size-8 place-items-center rounded-full bg-bg text-sm" aria-hidden>🔒</span>}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{c.showcase ? c.company : `Marca de ${c.segment}`}</p>
                        <p className="text-xs text-mute">{PLATFORM_LABEL[c.platform]}, {dateBR(c.completedAt)}</p>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div><dd className="font-extrabold">{c.reach ? compact(c.reach) : "—"}</dd><dt className="text-[.7rem] text-mute">alcance</dt></div>
                      <div><dd className="font-extrabold">{c.clicks ? compact(c.clicks) : "—"}</dd><dt className="text-[.7rem] text-mute">cliques</dt></div>
                      <div><dd className={`font-extrabold ${c.sales ? "text-jade" : ""}`}>{c.sales ? brl(c.sales).replace(",00", "") : "—"}</dd><dt className="text-[.7rem] text-mute">vendas</dt></div>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 rounded-2xl bg-white p-5 text-mute ring-1 ring-line">Os resultados aparecem aqui depois das primeiras parcerias concluídas.</p>}
          </section>

          {/* público */}
          <section id="publico" className="scroll-mt-36">
            <h2 className="text-[1.6rem] font-extrabold">Público</h2>
            <p className="text-sm text-mute" data-testid="audience-source">{audienceSourceLabel(p.audienceSource, p.audienceUpdatedAt)}</p>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-[20px] bg-white p-5 ring-1 ring-line">
                <h3 className="mb-3 font-bold">Seguidores por rede</h3>
                <NetworkBars networks={accounts.map((a) => ({ platform: a.platform, followers: a.followers }))} />
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-mute">Público feminino</dt><dd className="font-extrabold">{p.audienceFemalePct != null ? `${p.audienceFemalePct}%` : "—"}</dd></div>
                  {fullAudience
                    ? <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-mute">Cidade principal</dt><dd className="truncate font-extrabold">{p.audienceTopCity ?? "—"}</dd></div>
                    : <div className="rounded-xl bg-bg p-3"><dt className="text-xs text-mute">Faixa principal</dt><dd className="truncate font-extrabold">{topAge ?? p.audienceAge ?? "—"}</dd></div>}
                </dl>
              </div>
              {fullAudience ? (
                <div className="rounded-[20px] bg-white p-5 ring-1 ring-line">
                  <h3 className="mb-3 font-bold">Faixa etária</h3>
                  <AgeDonut ages={p.audienceAges} />
                  <p className="mt-3 text-sm text-ink-soft">Engajamento médio: <b>{p.engagementRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b>{p.engagementSource === "INSTAGRAM" && <span className="ml-1 text-xs font-bold text-jade">✓ Instagram</span>}</p>
                </div>
              ) : (
                <div className="grid place-items-center rounded-[20px] border-2 border-dashed border-violet/40 bg-white p-5 text-center" data-testid="audience-locked">
                  <div>
                    <p className="text-2xl" aria-hidden>🔒</p>
                    <h3 className="font-bold">Público completo</h3>
                    <p className="mt-1 text-sm text-mute">Faixas etárias, cidade principal e engajamento médio ficam no plano <b>Marca Pro</b>.</p>
                    <Link href="/planos#marcas" className="btn btn-sm mt-3 btn-pro">Conhecer o Pro</Link>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section id="portfolio" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">Portfólio</h2>
            <Portfolio items={portfolio} empty="Nenhum trabalho no portfólio ainda." />
          </section>

          <section id="avaliacoes" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">O que as marcas dizem</h2>
            <ReviewsBlock list={summary.list} criteria={summary.criteria} empty="As avaliações aparecem depois das primeiras parcerias concluídas." />
          </section>

          <section id="publicacoes" className="scroll-mt-36">
            <h2 className="mb-4 text-[1.6rem] font-extrabold">Publicações na Influ</h2>
            {posts.length ? (
              <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
                {posts.map((x) => <PostCard key={x.id} p={toPostView(x)} meId={me.id} />)}
              </div>
            ) : <p className="text-mute">Ainda sem publicações no feed.</p>}
          </section>

          {mine && <p className="text-sm text-mute">{p.profileViews} visitas ao seu perfil. <Link href="/destaque" className="font-semibold text-pink underline">Ficar em destaque</Link></p>}
        </div>
      </div>
    </div>
  );
}

async function MatchExplanation({ brand, influencer }: { brand: string; influencer: string }) {
  const text = await explainMatch(brand, influencer);
  return <p className="mt-1 text-sm text-ink-soft">{text ?? "Não foi possível gerar a análise agora."}</p>;
}
