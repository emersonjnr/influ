// Faixa de cases de sucesso: incentiva quem chega a fechar a primeira parceria.
import Link from "next/link";
import type { SuccessCase } from "@/lib/cases";
import { PLATFORM_LABEL } from "@/lib/constants";
import { Avatar, Medal } from "./ui";

function ago(d: Date | null) {
  if (!d) return "";
  const days = Math.max(0, Math.round((Date.now() - +d) / 86400_000));
  return days === 0 ? "hoje" : days === 1 ? "ontem" : `há ${days} dias`;
}

export function SuccessCases({ items, title = "Parcerias que deram certo", linkProfiles = true }: { items: SuccessCase[]; title?: string; linkProfiles?: boolean }) {
  if (!items.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((c) => (
          <li key={c.id} className="w-[17.5rem] shrink-0 snap-start">
            <article className="panel flex h-full flex-col p-4">
              <div className="flex items-center">
                <Avatar name={c.influencer.name} src={c.influencer.avatarUrl} size={36} />
                <span className="-ml-2 rounded-full ring-2 ring-white"><Avatar name={c.brand.name} src={c.brand.avatarUrl} size={36} /></span>
                <span className="ml-auto text-xs text-mute">{ago(c.completedAt)}</span>
              </div>
              <p className="mt-2 text-sm leading-snug">
                {linkProfiles ? <Link href={`/influenciadores/${c.influencer.id}`} className="font-bold hover:text-plum">{c.influencer.name}</Link> : <b>{c.influencer.name}</b>}
                {" e "}
                {linkProfiles ? <Link href={`/marcas/${c.brand.id}`} className="font-bold hover:text-plum">{c.brand.name}</Link> : <b>{c.brand.name}</b>}
                {" fecharam "}<span className="text-ink-soft">“{c.title}”</span>
              </p>
              {c.quote && <p className="mt-2 line-clamp-3 text-sm text-ink-soft">“{c.quote}” <span className="text-mute">— {c.quoteBy}</span></p>}
              <div className="mt-auto flex items-center gap-2 pt-3 text-xs">
                <Medal tier={c.tier} />
                <span className="text-mute">{PLATFORM_LABEL[c.platform]}</span>
                {c.rating && <span className="ml-auto font-semibold"><span className="text-ouro">★</span> {c.rating}</span>}
              </div>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
