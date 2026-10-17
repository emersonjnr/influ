// Partes compartilhadas entre o perfil do influenciador e o da marca.
import type { PortfolioItem, SocialLinks, Tier } from "@/db/schema";
import { SOCIAL_LABEL, PLATFORM_LABEL } from "@/lib/constants";
import { Avatar } from "./ui";

/** Capa do perfil: a foto enviada, ou um padrão na cor do nível */
export function Cover({ src, tier }: { src?: string | null; tier: Tier }) {
  return (
    <div className={`tierline-${tier} relative h-36 overflow-hidden rounded-t-[20px] sm:h-48`}
      style={src ? undefined : { background: "linear-gradient(120deg, var(--tier), color-mix(in srgb, var(--tier) 35%, var(--color-ink)))" }}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : (
        <svg className="absolute inset-0 size-full opacity-15" aria-hidden>
          <defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2" fill="#fff" /></pattern></defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
        </svg>
      )}
    </div>
  );
}

export function ProfileAvatar({ name, src }: { name: string; src?: string | null }) {
  return (
    <span className="relative z-10 -mt-14 inline-block rounded-full border-4 border-brand bg-white sm:-mt-16">
      <Avatar name={name} src={src} size={104} />
    </span>
  );
}

export function SocialList({ links }: { links: SocialLinks }) {
  const entries = Object.entries(links).filter(([, v]) => v);
  if (!entries.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Redes sociais">
      {entries.map(([k, v]) => (
        <li key={k}>
          <a href={v} target="_blank" rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line bg-white px-3 py-1 text-sm font-semibold text-ink-soft hover:border-plum hover:text-plum">
            {SOCIAL_LABEL[k] ?? k}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M7 17 17 7M8 7h9v9" /></svg>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Portfolio({ items, empty }: { items: PortfolioItem[]; empty: string }) {
  if (!items.length) return <p className="text-mute">{empty}</p>;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => {
        const body = (
          <>
            <div className="aspect-[4/3] overflow-hidden rounded-t-[20px] bg-plum-soft">
              {it.imageUrl
                ? <img src={it.imageUrl} alt="" className="size-full object-cover" />
                : <div className="grid size-full place-items-center px-6 text-center display text-lg font-bold text-plum">{it.partner ?? it.title}</div>}
            </div>
            <div className="p-4">
              <p className="font-bold">{it.title}</p>
              {(it.partner || it.platform) && (
                <p className="text-sm text-mute">{[it.partner, it.platform && PLATFORM_LABEL[it.platform]].filter(Boolean).join(" · ")}</p>
              )}
              {it.results && <p className="mt-2 text-sm font-semibold text-jade">{it.results}</p>}
            </div>
          </>
        );
        return (
          <li key={it.id} className="panel overflow-hidden">
            {it.url ? <a href={it.url} target="_blank" rel="noopener noreferrer nofollow" className="block hover:opacity-90">{body}</a> : body}
          </li>
        );
      })}
    </ul>
  );
}

type ReviewRow = { id: string; rating: number; comment: string; createdAt: Date; author: { name: string; brand?: { companyName: string } | null } };

/** Bloco de avaliações: médias por critério + comentários */
export function ReviewsBlock({ list, criteria, empty }: { list: ReviewRow[]; criteria: { key: string; label: string; avg: number | null }[]; empty: string }) {
  if (!list.length) return <p className="text-mute">{empty}</p>;
  return (
    <div className="flex flex-col gap-3">
      <dl className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        {criteria.map((c) => (
          <div key={c.key}>
            <dt className="text-xs text-mute">{c.label}</dt>
            <dd className="mt-1 flex items-center gap-2">
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-bg">
                <span className="block h-full rounded-full bg-ouro" style={{ width: `${((c.avg ?? 0) / 5) * 100}%` }} />
              </span>
              <b className="w-8 text-right text-sm">{c.avg ? c.avg.toFixed(1) : "—"}</b>
            </dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-col gap-2">
        {list.slice(0, 10).map((r) => (
          <li key={r.id} className="panel p-4">
            <p className="text-sm"><span className="text-ouro">{"★".repeat(r.rating)}</span><span className="text-line">{"★".repeat(5 - r.rating)}</span>
              <b className="ml-2">{r.author.brand?.companyName ?? r.author.name}</b> <span className="text-mute">em {r.createdAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span></p>
            {r.comment && <p className="mt-1 text-ink-soft">{r.comment}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
