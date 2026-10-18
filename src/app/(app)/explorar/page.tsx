// EXPLORAR: o cardápio completo, com abas (Serviços, Influenciadores, Marcas, Campanhas)
// e a gaveta de filtros do Figma. A busca em frase passa pela IA (ou pelas regras).
import Link from "next/link";
import { requireUser, userTier } from "@/lib/auth";
import { pickSponsored, interleave, isAd, type SponsoredItem } from "@/lib/sponsored";
import { SponsoredTile } from "@/components/sponsored";
import { parseSearch, aiEnabled } from "@/lib/ai";
import { searchInfluencers, favoriteIds, type Filters } from "@/lib/search";
import { listBrands, listCampaignBanners, listServices, networksOf } from "@/lib/vitrine";
import { AGE_BANDS, NICHES, PLATFORMS, PLATFORM_LABEL, STATES, TIER_INFO, brl, visibleTiers } from "@/lib/constants";
import { Empty } from "@/components/ui";
import { BrandTile, CampaignBanner, InfluencerTile, ServiceCard } from "@/components/cards";
import { FavoriteButton } from "@/components/favorite-button";
import type { Tier } from "@/db/schema";

export const metadata = { title: "Explorar" };
type SP = { q?: string; tab?: string; nicho?: string; rede?: string | string[]; uf?: string; nivel?: string; ordem?: string; preco?: string; sexo?: string; idade?: string; fav?: string };
// Serviços x Campanhas (a dúvida mais comum):
//  - SERVIÇO  = o criador anuncia o que vende, com preço e prazo fechados → a MARCA compra.
//  - CAMPANHA = a marca anuncia o que precisa, com orçamento → o CRIADOR se candidata.
const TAB_INFO: Record<string, [string, string]> = {
  servicos: ["Serviços prontos", "Pacotes que os criadores vendem com preço e prazo fechados. Escolha, pague e o criador publica, como pedir num cardápio."],
  influenciadores: ["Influenciadores", "Perfis completos para você mandar uma proposta sob medida."],
  campanhas: ["Campanhas", "Vagas que as marcas abriram, com orçamento. Candidate-se e combine os detalhes no chat."],
  marcas: ["Marcas", "Empresas do seu nível. Veja o histórico delas e mande uma proposta."],
};
const ROLE_TABS: Record<string, string[]> = {
  BRAND: ["servicos", "influenciadores"], INFLUENCER: ["campanhas", "marcas"], ADMIN: ["influenciadores", "marcas", "servicos", "campanhas"],
};

export default async function Explorar({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const tab = sp.tab ?? (me.role === "INFLUENCER" ? "campanhas" : "influenciadores");
  const myTier = me.role === "ADMIN" ? null : userTier(me);
  // anúncio nativo: 1 card "Patrocinado" a cada 6 resultados, no máx. 2 (nunca para quem filtra favoritos)
  const ads = myTier && sp.fav !== "1" ? await pickSponsored({ id: me.id, role: me.role, tier: myTier }, 2) : [];
  const redes = ([] as string[]).concat(sp.rede ?? []).filter(Boolean);
  const maxPrice = Number(sp.preco) || undefined;

  // frase livre -> filtros (IA ou regras); filtros manuais completam
  const ai = sp.q?.trim() ? await parseSearch(sp.q) : null;
  const f: Filters = {
    niches: [...new Set([...(ai?.niches ?? []), ...(sp.nicho ? [sp.nicho] : [])])],
    platforms: [...new Set([...(ai?.platforms ?? []), ...redes])],
    state: sp.uf || ai?.state, city: ai?.city,
    tiers: sp.nivel ? [sp.nivel as Tier] : ai?.tiers, maxPrice: maxPrice ?? ai?.maxPrice, minRating: ai?.minRating, keywords: ai?.keywords,
    gender: sp.sexo === "F" || sp.sexo === "M" ? sp.sexo : undefined, age: sp.idade || undefined,
  };
  const understood = ai && [
    ...f.niches!, ...f.platforms!.map((p) => PLATFORM_LABEL[p]), f.city && `cidade: ${f.city}`, f.state && `estado: ${f.state}`,
    ...(f.tiers ?? []).map((t) => `nível ${TIER_INFO[t].label}`), f.maxPrice && `até ${brl(f.maxPrice * 100)}`, ...(f.keywords ?? []).map((k) => `“${k}”`),
  ].filter(Boolean);
  const keep = (extra: Record<string, string>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...extra })) for (const x of ([] as string[]).concat(v ?? [])) if (x) u.append(k, x);
    return `/explorar?${u}`;
  };
  const anyFilter = sp.q || sp.nicho || redes.length || sp.uf || sp.nivel || sp.preco || sp.sexo || sp.idade || sp.fav;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.8rem] sm:text-[2.2rem]">Explorar</h1>
          <p className="text-sm text-mute">{myTier ? `Você vê os níveis ${visibleTiers(myTier).map((t) => TIER_INFO[t].label).join(", ")}.` : "Todos os níveis."} {aiEnabled() ? "Busque escrevendo do seu jeito: a IA entende." : ""}</p>
        </div>
      </div>

      {/* abas */}
      <nav aria-label="O que explorar" className="-mx-4 mt-4 overflow-x-auto px-4">
        <ul className="flex min-w-max gap-2">
          {[...new Set([...(ROLE_TABS[me.role] ?? ROLE_TABS.ADMIN), tab])].map((k) => [k, TAB_INFO[k]?.[0] ?? k] as const).map(([k, label]) => (
            <li key={k}>
              <Link href={keep({ tab: k })} aria-current={tab === k ? "page" : undefined}
                className={`block rounded-full px-4 py-2 text-sm font-bold ${tab === k ? "bg-brand-deep text-white" : "bg-white text-ink-soft ring-1 ring-line hover:ring-brand"}`}>{label}</Link>
            </li>
          ))}
        </ul>
      </nav>

      {TAB_INFO[tab] && <p className="mt-3 max-w-[70ch] text-sm text-ink-soft">{TAB_INFO[tab][1]}</p>}

      {understood && (
        <p className="mt-4 text-sm text-ink-soft" aria-live="polite">
          <b>{ai!.source === "ia" ? "A IA entendeu:" : "Entendi:"}</b>{" "}
          {understood.length ? understood.map((u) => <span key={String(u)} className="tag mr-1">{u}</span>) : "nenhum filtro específico, mostrando tudo."}
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[250px_1fr]">
        {/* gaveta de filtros (Figma): no celular abre e fecha; no computador fica fixa ao lado */}
        <details className="group rounded-2xl border border-line bg-white lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-extrabold [&::-webkit-details-marker]:hidden">
            <span>Filtros{anyFilter ? " (ativos)" : ""}</span><span className="text-mute group-open:rotate-180">▾</span>
          </summary>
          <FilterForm sp={sp} tab={tab} redes={redes} tiers={myTier ? visibleTiers(myTier) : (Object.keys(TIER_INFO) as Tier[])} />
        </details>
        <aside className="hidden rounded-2xl border border-line bg-white lg:sticky lg:top-24 lg:block lg:self-start" aria-label="Filtros">
          <div className="flex items-center justify-between p-4 pb-0 font-extrabold">
            Filtros {anyFilter && <Link href={`/explorar?tab=${tab}`} className="text-sm font-semibold text-pink">Limpar</Link>}
          </div>
          <FilterForm sp={sp} tab={tab} redes={redes} tiers={myTier ? visibleTiers(myTier) : (Object.keys(TIER_INFO) as Tier[])} />
        </aside>
        <div className="min-w-0">
          {tab === "servicos" && <ServicesGrid tier={myTier} f={f} sp={sp} ads={ads} />}
          {tab === "influenciadores" && <InfluencersGrid f={f} sort={sp.ordem ?? "match"} me={me} myTier={myTier} onlyFav={sp.fav === "1"} ads={ads} />}
          {tab === "marcas" && <BrandsGrid tier={myTier} q={sp.q} segment={sp.nicho} ads={ads} />}
          {tab === "campanhas" && <CampaignsGrid tier={myTier} ads={ads} />}
        </div>
      </div>
    </div>
  );
}

function FilterForm({ sp, tab, redes, tiers }: { sp: SP; tab: string; redes: string[]; tiers: Tier[] }) {
  const sortOptions = tab === "servicos"
    ? [["relevancia", "Relevância"], ["recentes", "Recentes"], ["nota", "Avaliação"], ["preco", "Menor preço"]]
    : [["match", "Mais compatíveis"], ["nota", "Avaliação"], ["engajamento", "Engajamento"], ["seguidores", "Seguidores"], ["preco", "Menor preço"]];
  return (
    <form action="/explorar" className="flex flex-col gap-5 p-4 text-sm">
      <input type="hidden" name="tab" value={tab} />
      {sp.q && <input type="hidden" name="q" value={sp.q} />}
      {(tab === "servicos" || tab === "influenciadores") && (
        <fieldset>
          <legend className="mb-2 font-bold">Organizar por</legend>
          <div className="flex flex-col gap-1.5">
            {sortOptions.map(([v, l], i) => (
              <label key={v} className="flex items-center gap-2"><input type="radio" name="ordem" value={v} defaultChecked={(sp.ordem ?? sortOptions[0][0]) === v || (!sp.ordem && i === 0)} className="accent-brand" />{l}</label>
            ))}
          </div>
        </fieldset>
      )}
      {(tab === "servicos" || tab === "influenciadores") && (
        <label className="block">
          <span className="mb-2 block font-bold">Preço até</span>
          <PriceRange value={Number(sp.preco) || 0} />
        </label>
      )}
      {tab !== "marcas" && tab !== "campanhas" && (
        <fieldset>
          <legend className="mb-2 font-bold">Plataforma</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {PLATFORMS.map((p) => (
              <label key={p} className="flex items-center gap-2"><input type="checkbox" name="rede" value={p} defaultChecked={redes.includes(p)} className="accent-brand" />{PLATFORM_LABEL[p]}</label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="block"><span className="mb-1.5 block font-bold">{tab === "marcas" ? "Segmento" : "Tags / nicho"}</span>
        <select name="nicho" defaultValue={sp.nicho ?? ""} className="input py-2"><option value="">Todos</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</select>
      </label>
      {tab === "influenciadores" && (
        <>
          <fieldset>
            <legend className="mb-2 font-bold">Sexo do público</legend>
            <div className="flex flex-wrap gap-1.5">
              {[["", "Todos"], ["F", "Mais mulheres"], ["M", "Mais homens"]].map(([v, l]) => (
                <label key={v} className="chip"><input type="radio" name="sexo" value={v} defaultChecked={(sp.sexo ?? "") === v} /><span>{l}</span></label>
              ))}
            </div>
          </fieldset>
          <label className="block"><span className="mb-1.5 block font-bold">Idade do público</span>
            <select name="idade" defaultValue={sp.idade ?? ""} className="input py-2"><option value="">Todas</option>{AGE_BANDS.map((a) => <option key={a} value={a}>{a} anos</option>)}</select>
          </label>
          <label className="block"><span className="mb-1.5 block font-bold">Estado</span>
            <select name="uf" defaultValue={sp.uf ?? ""} className="input py-2"><option value="">Todos</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
          </label>
          <label className="block"><span className="mb-1.5 block font-bold">Nível</span>
            <select name="nivel" defaultValue={sp.nivel ?? ""} className="input py-2"><option value="">Todos que você vê</option>{tiers.map((t) => <option key={t} value={t}>{TIER_INFO[t].label}</option>)}</select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" name="fav" value="1" defaultChecked={sp.fav === "1"} className="accent-pink" /> Só favoritos ♥</label>
        </>
      )}
      <button className="btn">Aplicar filtros</button>
    </form>
  );
}

function PriceRange({ value }: { value: number }) {
  // controle nativo (funciona sem JavaScript); o valor aparece ao lado no navegador moderno via output
  return (
    <div className="flex items-center gap-2">
      <input type="range" name="preco" min={0} max={20000} step={50} defaultValue={value || 20000} className="flex-1 accent-jade" aria-label="Preço máximo" />
      <span className="w-20 text-right text-xs font-bold text-jade">{value ? brl(value * 100) : "qualquer"}</span>
    </div>
  );
}

const AdLi = ({ ad, i }: { ad: SponsoredItem; i: number }) => <li key={`ad${i}`}><SponsoredTile ad={ad} /></li>;

async function ServicesGrid({ tier, f, sp, ads }: { tier: Tier | null; f: Filters; sp: SP; ads: SponsoredItem[] }) {
  const all = await listServices(tier, {
    sort: sp.ordem, maxPrice: f.maxPrice && f.maxPrice < 20000 ? f.maxPrice : undefined, niche: f.niches?.[0],
    q: sp.q && !f.niches?.length && !f.platforms?.length ? sp.q : undefined,
  });
  const list = f.platforms?.length ? all.filter((s) => f.platforms!.includes(s.platform)) : all;
  if (!list.length) return <Empty title="Nenhum serviço com esses filtros" text="Tente outra plataforma ou aumente o preço." />;
  return (
    <>
      <p className="mb-3 text-sm text-mute">{list.length} serviço{list.length > 1 ? "s" : ""}</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 xl:grid-cols-4">
        {interleave(list, ads, 4).map((s, i) => isAd(s) ? <AdLi key={`ad${i}`} ad={s.ad} i={i} /> : <li key={s.id}><ServiceCard s={s} /></li>)}
      </ul>
    </>
  );
}

async function InfluencersGrid({ f, sort, me, myTier, onlyFav, ads }: { f: Filters; sort: string; me: Awaited<ReturnType<typeof requireUser>>; myTier: Tier | null; onlyFav: boolean; ads: SponsoredItem[] }) {
  const favs = await favoriteIds(me.id);
  const all = await searchInfluencers({ ...f, maxPrice: f.maxPrice && f.maxPrice < 20000 ? f.maxPrice : undefined }, myTier, {
    niches: me.brand ? [me.brand.segment] : [], platforms: [], state: me.state, city: me.city, tier: myTier ?? undefined,
  }, sort);
  const list = onlyFav ? all.filter((p) => favs.has(p.userId)) : all;
  if (!list.length) return <Empty title={onlyFav ? "Nenhum favorito com esses filtros" : "Nenhum influenciador com esses filtros"} text="Tente tirar um filtro ou escrever a busca de outro jeito." />;
  const nets = await networksOf(list.map((p) => p.userId));
  return (
    <>
      <p className="mb-3 text-sm text-mute">{list.length} influenciador{list.length > 1 ? "es" : ""} · ordenados por {sort === "match" ? "compatibilidade" : sort}</p>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
        {interleave(list, ads, 4).map((p, i) => isAd(p) ? <AdLi key={`ad${i}`} ad={p.ad} i={i} /> : (
          <li key={p.id} className="relative">
            <InfluencerTile p={{ ...p, coverUrl: null, networks: nets.get(p.userId) ?? [] }} />
            <span className="absolute right-2 top-2 rounded-full bg-white/95 shadow"><FavoriteButton targetUserId={p.userId} initial={favs.has(p.userId)} /></span>
            <span className="absolute bottom-[3.6rem] right-3 rounded-full bg-white px-2 py-0.5 text-xs font-extrabold text-brand-deep shadow" title="Compatibilidade">{p.score}%</span>
          </li>
        ))}
      </ul>
    </>
  );
}

async function BrandsGrid({ tier, q, segment, ads }: { tier: Tier | null; q?: string; segment?: string; ads: SponsoredItem[] }) {
  const list = await listBrands(tier, { q, segment });
  if (!list.length) return <Empty title="Nenhuma marca encontrada" text="Tente outro segmento." />;
  return <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">{interleave(list, ads, 4).map((b, i) => isAd(b) ? <AdLi key={`ad${i}`} ad={b.ad} i={i} /> : <li key={b.id}><BrandTile b={b} /></li>)}</ul>;
}

async function CampaignsGrid({ tier, ads }: { tier: Tier | null; ads: SponsoredItem[] }) {
  const list = await listCampaignBanners(tier, 60);
  if (!list.length) return <Empty title="Nenhuma campanha aberta" text="Novas campanhas aparecem aqui assim que as marcas publicam." />;
  return <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-5">{interleave(list, ads, 5).map((c, i) => isAd(c) ? <AdLi key={`ad${i}`} ad={c.ad} i={i} /> : <li key={c.id}><CampaignBanner c={c} /></li>)}</ul>;
}
