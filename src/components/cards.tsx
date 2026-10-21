// Cards da vitrine. Inspirados no cardápio do iFood (produto, loja, banner)
// e nas telas do Figma (Top influ, Top marcas).
import Link from "next/link";
import type { Tier } from "@/db/schema";
import { audience, brl, compact, formatDuration, formatHours, PLATFORM_LABEL } from "@/lib/constants";
import { Avatar, Medal, BoostTag } from "./ui";

// ---------- ícones simplificados das redes ----------
export function PlatformIcon({ p, size = 22 }: { p: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", "aria-label": PLATFORM_LABEL[p] ?? p, role: "img" as const };
  switch (p) {
    case "INSTAGRAM":
      return (
        <svg {...common}><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#feda75" /><stop offset=".45" stopColor="#d62976" /><stop offset="1" stopColor="#4f5bd5" /></linearGradient></defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)" /><circle cx="12" cy="12" r="4.3" fill="none" stroke="#fff" strokeWidth="2" /><circle cx="17.3" cy="6.7" r="1.3" fill="#fff" /></svg>
      );
    case "YOUTUBE":
      return <svg {...common}><rect x="1.5" y="5" width="21" height="14" rx="4.5" fill="#ff0033" /><path d="M10 9v6l5-3z" fill="#fff" /></svg>;
    case "TIKTOK":
      return <svg {...common}><circle cx="12" cy="12" r="11" fill="#111" /><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.2-2.6" fill="none" stroke="#25f4ee" strokeWidth="1.8" /><path d="M13.5 6c.4 1.7 1.7 2.9 3.4 3" fill="none" stroke="#fe2c55" strokeWidth="1.8" /></svg>;
    case "X":
      return <svg {...common}><rect x="2" y="2" width="20" height="20" rx="6" fill="#111" /><path d="m7.5 7 9 10M16.5 7l-9 10" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>;
    case "TWITCH":
      return <svg {...common}><rect x="2" y="2" width="20" height="20" rx="6" fill="#9146ff" /><path d="M8 7h9v6l-3 3h-3l-2 2v-2H7V8z" fill="#fff" /><path d="M11 10v3M14 10v3" stroke="#9146ff" strokeWidth="1.5" /></svg>;
    case "DISCORD":
      return <svg {...common}><rect x="2" y="2" width="20" height="20" rx="6" fill="#5865f2" /><path d="M7.5 8.5c3-1.4 6-1.4 9 0 .9 2.4 1.2 4.6 1 6.8-1.2.9-2.4 1.4-3.6 1.7l-.7-1.2c-1.8.4-2.6.4-4.4 0l-.7 1.2c-1.2-.3-2.4-.8-3.6-1.7-.2-2.2.1-4.4 1-6.8z" fill="#fff" /><circle cx="10" cy="12.6" r="1.1" fill="#5865f2" /><circle cx="14" cy="12.6" r="1.1" fill="#5865f2" /></svg>;
    case "TELEGRAM":
      return <svg {...common}><circle cx="12" cy="12" r="10.5" fill="#26a5e4" /><path d="m6.5 11.6 10.2-4c.5-.2.9.1.8.7l-1.7 8.2c-.1.6-.5.7-1 .4l-2.7-2-1.3 1.3c-.2.2-.3.3-.6.3l.2-2.8 5.1-4.6c.2-.2 0-.3-.3-.1l-6.3 4-2.7-.9c-.6-.2-.6-.6.1-.9z" fill="#fff" /></svg>;
    case "KWAI":
      return <svg {...common}><rect x="2" y="2" width="20" height="20" rx="6" fill="#ff7a00" /><path d="M8 9h6v6H8z" fill="#fff" /><path d="m14 11 3-2v6l-3-2" fill="#fff" /></svg>;
    default: {
      // demais redes: selo genérico com a sigla, na cor da rede
      const b = BADGE[p];
      if (!b) return <svg {...common}><circle cx="12" cy="12" r="10" fill="#00b2bd" /></svg>;
      return <svg {...common}><rect x="2" y="2" width="20" height="20" rx="6" fill={b[1]} /><text x="12" y="15.5" textAnchor="middle" fontSize="9" fontWeight="800" fontFamily="system-ui, sans-serif" fill={b[2] ?? "#fff"}>{b[0]}</text></svg>;
    }
  }
}
const BADGE: Record<string, [string, string, string?]> = {
  FACEBOOK: ["FB", "#1877f2"], THREADS: ["TH", "#111"], PINTEREST: ["PI", "#e60023"], LINKEDIN: ["LI", "#0a66c2"],
  SNAPCHAT: ["SC", "#fffc00", "#111"], KICK: ["KI", "#53fc18", "#111"],
};

// ---------- capa gerada (quando o serviço/campanha não tem foto) ----------
const PALETTES = [
  ["#00b2bd", "#007f88"], ["#ff6a13", "#f2295b"], ["#7c3aed", "#f2295b"], ["#ffb800", "#ff6a13"],
  ["#13a35a", "#00b2bd"], ["#f2295b", "#7c3aed"], ["#0a8fb0", "#7c3aed"],
];
export function GenCover({ seed, title, sub, platform, className = "" }: { seed: string; title: string; sub?: string; platform?: string; className?: string }) {
  const [a, b] = PALETTES[[...seed].reduce((s, c) => s + c.charCodeAt(0), 0) % PALETTES.length];
  return (
    <div className={`relative flex aspect-[4/3] w-full flex-col justify-end overflow-hidden rounded-[14px] p-3 text-white ${className}`}
      style={{ background: `linear-gradient(135deg, ${a}, ${b})` }} aria-hidden>
      <span className="absolute -right-6 -top-6 size-28 rounded-full bg-white/15" />
      <span className="absolute -bottom-10 -left-4 size-24 rounded-full bg-white/10" />
      {platform && <span className="absolute left-3 top-3 rounded-lg bg-white/90 p-1"><PlatformIcon p={platform} size={20} /></span>}
      <span className="relative text-[1.15rem] font-extrabold leading-tight drop-shadow-sm">{title}</span>
      {sub && <span className="relative text-xs font-semibold text-white/85">{sub}</span>}
    </div>
  );
}

function Cover({ src, seed, title, sub, platform }: { src?: string | null; seed: string; title: string; sub?: string; platform?: string }) {
  if (!src) return <GenCover seed={seed} title={title} sub={sub} platform={platform} />;
  return (
    <div className="relative">
      <img src={src} alt="" className="cover" loading="lazy" />
      {platform && <span className="absolute right-2 top-2 rounded-lg bg-white/95 p-1 shadow-sm"><PlatformIcon p={platform} size={20} /></span>}
    </div>
  );
}

export function Stars({ rating, count }: { rating: number; count: number }) {
  if (!count) return <span className="badge badge-new">Novo</span>;
  return <span className="text-[.82rem] font-semibold text-[#8a6200]"><span className="text-sun">★</span> {rating.toFixed(1)} <span className="font-normal text-mute">({count})</span></span>;
}

// ---------- 1) card de serviço (o "produto" do cardápio) ----------
export type ServiceCardData = {
  id: string; title: string; price: number; format: string; durationSec: number | null; platform: string;
  imageUrl: string | null; deliveryHours: number | null; deliveryDays: number; addons: { name: string; price: number }[];
  userId: string; name: string; avatarUrl: string | null; handle: string; rating: number; reviewsCount: number; boosted?: boolean;
};
export function ServiceCard({ s }: { s: ServiceCardData }) {
  const dur = formatDuration(s.durationSec);
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-line bg-white p-2 shadow-[0_2px_10px_rgba(16,39,43,.05)]">
      <Link href={`/servicos/${s.id}`} className="block">
        <Cover src={s.imageUrl} seed={s.id} title={`${s.format}${dur ? ` · ${dur}` : ""}`} sub={PLATFORM_LABEL[s.platform]} platform={s.platform} />
        <h3 className="mt-2.5 line-clamp-2 px-1 text-[.95rem] font-semibold leading-snug group-hover:text-brand-deep">{s.title}</h3>
      </Link>
      <p className="mt-1 px-1 text-xs text-mute">{s.format}{dur ? ` de ${dur}` : ""}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
        <b className="text-[1.02rem] text-jade">{brl(s.price)}</b>
        {s.addons.length > 0 && <span className="perk perk-green">+{s.addons.length} extras</span>}
      </p>
      <Link href={`/influenciadores/${s.userId}`} className="mt-auto flex items-center gap-2 border-t border-line px-1 pt-2.5 text-xs text-ink-soft hover:text-brand-deep">
        <Avatar name={s.name} size={28} src={s.avatarUrl} />
        <span className="min-w-0 flex-1 truncate">{s.handle} • {formatHours(s.deliveryHours ?? s.deliveryDays * 24)}</span>
        {s.boosted && <span className="badge badge-hot">Destaque</span>}
      </Link>
    </article>
  );
}

// ---------- 2) card "Top influ" (Figma) ----------
export type InfluencerTileData = {
  userId: string; name: string; avatarUrl: string | null; coverUrl: string | null; niches: string[]; tier: Tier;
  rating: number; reviewsCount: number; networks: { platform: string; followers: number }[]; boostId?: string | null;
};
export function InfluencerTile({ p }: { p: InfluencerTileData }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(16,39,43,.05)]">
      <Link href={`/influenciadores/${p.userId}${p.boostId ? `?d=${p.boostId}` : ""}`} className="relative block">
        {/* padrão único: capa (ou degradê) no fundo + foto ou iniciais no círculo do meio */}
        <AvatarCover name={p.name} seed={p.userId} src={p.avatarUrl} cover={p.coverUrl} />
        {p.boostId && <span className="absolute left-2 top-2"><BoostTag /></span>}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <Link href={`/influenciadores/${p.userId}`} className="truncate font-bold hover:text-brand-deep">{p.name}</Link>
        <p className="truncate text-xs capitalize text-mute">{p.niches.slice(0, 2).join(" | ")}</p>
        <div className="mt-1 flex items-center gap-2"><Stars rating={p.rating} count={p.reviewsCount} /><Medal tier={p.tier} /></div>
        <ul className="mt-2 flex flex-col gap-1">
          {p.networks.slice(0, 3).map((n) => (
            <li key={n.platform} className="flex items-center gap-1.5 rounded-md bg-bg px-1.5 py-0.5 text-[.72rem] text-ink-soft">
              <PlatformIcon p={n.platform} size={14} />{audience(n.platform, n.followers)}
            </li>
          ))}
        </ul>
        {/* mt-auto: o botão fica sempre no pé do card, tenha o criador 1 ou 3 redes */}
        <div className="mt-auto pt-3"><Link href={`/influenciadores/${p.userId}#servicos`} className="btn btn-hot btn-sm w-full">Serviços</Link></div>
      </div>
    </article>
  );
}

export function AvatarCover({ name, seed, src, cover, size = 92 }: { name: string; seed?: string; src?: string | null; cover?: string | null; size?: number }) {
  const [a, b] = PALETTES[[...(seed ?? name)].reduce((s, c) => s + c.charCodeAt(0), 0) % PALETTES.length];
  return (
    <div className="relative grid aspect-square w-full place-items-center overflow-hidden" style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>
      {cover && <img src={cover} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />}
      <span className="relative rounded-full bg-white/80 p-1 shadow-lg ring-4 ring-white/60"><Avatar name={name} size={size} src={src} /></span>
    </div>
  );
}

// ---------- 3) linha estilo "lista de lojas" do iFood ----------
export function StoreRow({ href, name, avatarUrl, badge, meta, perks, rating, count }: {
  href: string; name: string; avatarUrl: string | null; badge?: { label: string; kind: "hot" | "new" | "star" } | null;
  meta: string; perks: { label: string; green?: boolean }[]; rating: number; count: number;
}) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl p-2 hover:bg-white">
      <span className="shrink-0 rounded-full ring-1 ring-line"><Avatar name={name} size={84} src={avatarUrl} /></span>
      <div className="min-w-0 flex-1">
        {badge && <span className={`badge badge-${badge.kind}`}>{badge.kind === "star" ? "★ " : ""}{badge.label}</span>}
        <p className="truncate font-bold group-hover:text-brand-deep">{name}</p>
        <p className="truncate text-[.82rem] text-mute">{meta}</p>
        <div className="mt-1 flex flex-wrap gap-1">{perks.map((pk) => <span key={pk.label} className={`perk ${pk.green ? "perk-green" : ""}`}>{pk.label}</span>)}</div>
        {count > 0 && <div className="mt-1"><Stars rating={rating} count={count} /></div>}
      </div>
    </Link>
  );
}

// ---------- 4) banner de campanha (como os quadrados promocionais do iFood) ----------
export function CampaignBanner({ c }: { c: { id: string; title: string; budget: number; imageUrl: string | null; company: string; brandAvatar: string | null; platforms: string[]; boostId?: string | null; summary?: string | null } }) {
  const [a, b] = PALETTES[[...c.id].reduce((s, ch) => s + ch.charCodeAt(0), 0) % PALETTES.length];
  return (
    <Link href={`/campanhas/${c.id}${c.boostId ? `?d=${c.boostId}` : ""}`} className="group block">
      <div className="relative aspect-square overflow-hidden rounded-2xl" style={{ background: `linear-gradient(150deg, ${a}, ${b})` }}>
        {c.imageUrl && <img src={c.imageUrl} alt="" className="absolute inset-0 size-full object-cover opacity-90" loading="lazy" />}
        <div className={`absolute inset-0 flex flex-col justify-between p-3 text-white ${c.imageUrl ? "bg-gradient-to-t from-black/70 via-black/10 to-transparent" : ""}`}>
          <div className="flex items-start justify-between">
            <span className="rounded-full bg-white p-0.5"><Avatar name={c.company} size={30} src={c.brandAvatar} /></span>
            {c.boostId && <span className="rounded-md bg-white px-1.5 py-0.5 text-[.65rem] font-extrabold uppercase text-pink">destaque</span>}
          </div>
          <div>
            <p className="text-[.7rem] font-bold uppercase tracking-wide text-white/85">até</p>
            <p className="display text-[1.7rem] font-extrabold leading-none">{brl(c.budget).replace(",00", "")}</p>
            <p className="mt-1 line-clamp-2 text-sm font-bold leading-tight">{c.title}</p>
          </div>
        </div>
      </div>
      <p className="mt-2 truncate text-center text-[.85rem] text-ink-soft group-hover:text-brand-deep">{c.company}</p>
      {c.summary && <p className="line-clamp-2 text-center text-xs text-mute">{c.summary}</p>}
    </Link>
  );
}

// ---------- 5) card "Top marcas" (Figma) ----------
export function BrandTile({ b }: { b: { userId: string; companyName: string; segment: string; avatarUrl: string | null; coverUrl: string | null; rating: number; reviewsCount: number; openCampaigns: number; topBudget: number; tier: Tier; boosted?: boolean; boostId?: string | null } }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(16,39,43,.05)]">
      <Link href={`/marcas/${b.userId}${b.boostId ? `?d=${b.boostId}` : ""}`} className="relative grid h-28 place-items-center overflow-hidden"
        style={b.coverUrl ? undefined : { background: `linear-gradient(135deg, ${PALETTES[[...b.userId].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length].join(", ")})` }}>
        {b.coverUrl && <img src={b.coverUrl} alt="" className="absolute inset-0 size-full object-cover" />}
        <span className="relative rounded-full bg-white p-1 shadow"><Avatar name={b.companyName} size={64} src={b.avatarUrl} /></span>
        {b.boosted && <span className="absolute left-2 top-2"><BoostTag /></span>}
      </Link>
      <div className="flex flex-1 flex-col p-3">
        <Link href={`/marcas/${b.userId}`} className="truncate font-bold hover:text-brand-deep">{b.companyName}</Link>
        <p className="truncate text-xs capitalize text-mute">{b.segment}</p>
        <div className="mt-1 flex items-center gap-2"><Stars rating={b.rating} count={b.reviewsCount} /><Medal tier={b.tier} /></div>
        <p className="mt-2 text-xs text-ink-soft">{b.openCampaigns ? <>{b.openCampaigns} campanha{b.openCampaigns > 1 ? "s" : ""} · até <b className="text-jade">{brl(b.topBudget)}</b></> : "Sem campanhas abertas"}</p>
        <Link href={`/marcas/${b.userId}#campanhas`} className="btn btn-hot btn-sm mt-auto w-full">Ofertas</Link>
      </div>
    </article>
  );
}

export function SectionHead({ title, sub, href, cta = "Ver mais" }: { title: string; sub?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h2 className="section-title">{title}</h2>
        {sub && <p className="text-sm text-mute">{sub}</p>}
      </div>
      {href && <Link href={href} className="shrink-0 text-sm font-semibold text-pink hover:underline">{cta}</Link>}
    </div>
  );
}

