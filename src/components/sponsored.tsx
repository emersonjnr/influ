// Card "Patrocinado": anúncio nativo, sempre identificado e com "por que estou vendo isto?".
import Link from "next/link";
import type { SponsoredItem } from "@/lib/sponsored";
import { AvatarCover } from "./cards";

const KIND: Record<SponsoredItem["kind"], string> = { CRIADOR: "Criador", MARCA: "Marca", CAMPANHA: "Campanha" };

function Why() {
  return (
    <details className="relative text-[.7rem] text-mute">
      <summary className="cursor-pointer list-none underline-offset-2 hover:underline">por que?</summary>
      <p className="absolute right-0 z-20 mt-1 w-56 rounded-xl bg-ink p-2.5 text-xs leading-snug text-white shadow-lg">
        Esta conta pagou um destaque na Influ. Mostramos só quem é do seu nível ou vizinho, no máximo 1 a cada 6 itens, e sem rastrear você fora daqui.
      </p>
    </details>
  );
}

/** Versão "cartão" para as fileiras (mesma largura dos outros cards) */
export function SponsoredTile({ ad }: { ad: SponsoredItem }) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-dashed border-violet/40 bg-violet-soft/40 p-2.5" data-testid="sponsored" aria-label={`Patrocinado: ${ad.title}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md bg-white px-1.5 py-0.5 text-[.65rem] font-extrabold uppercase tracking-wide text-violet ring-1 ring-violet/30">Patrocinado</span>
        <Why />
      </div>
      <Link href={ad.href} className="group mt-2 flex flex-1 flex-col">
        <span className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-brand-soft">
          {/* campanha com imagem mostra a imagem; o resto segue o padrão dos cards: degradê + círculo */}
          {ad.kind === "CAMPANHA" && ad.image
            ? <img src={ad.image} alt="" className="size-full object-cover" loading="lazy" />
            : <span className="block size-full [&>div]:aspect-auto [&>div]:h-full"><AvatarCover name={ad.title} src={ad.kind === "CAMPANHA" ? null : ad.image} size={72} /></span>}
        </span>
        <span className="mt-2 text-[.7rem] font-bold uppercase text-mute">{KIND[ad.kind]}</span>
        <span className="line-clamp-2 text-[.95rem] font-semibold leading-snug group-hover:text-brand-deep">{ad.title}</span>
        <span className="line-clamp-2 text-xs text-mute">{ad.sub}</span>
        {ad.highlight && <span className="mt-1 text-sm font-bold text-jade">{ad.highlight}</span>}
        <span className="btn btn-sm mt-auto w-full btn-pro">{ad.cta}</span>
      </Link>
    </article>
  );
}

/** Versão larga, para o feed */
export function SponsoredWide({ ad }: { ad: SponsoredItem }) {
  return (
    <article className="rounded-[20px] border border-dashed border-violet/40 bg-white p-4" data-testid="sponsored" aria-label={`Patrocinado: ${ad.title}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md bg-violet-soft px-1.5 py-0.5 text-[.65rem] font-extrabold uppercase tracking-wide text-violet">Patrocinado · {KIND[ad.kind]}</span>
        <Why />
      </div>
      <Link href={ad.href} className="group mt-3 flex items-center gap-3">
        {ad.image ? <img src={ad.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" loading="lazy" /> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-brand-soft text-2xl font-bold text-brand-deep">{ad.title[0]}</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold group-hover:text-brand-deep">{ad.title}</span>
          <span className="line-clamp-2 text-sm text-mute">{ad.sub}</span>
          {ad.highlight && <span className="text-sm font-bold text-jade">{ad.highlight}</span>}
        </span>
        <span className="hidden shrink-0 sm:block"><span className="btn btn-sm btn-pro">{ad.cta}</span></span>
      </Link>
    </article>
  );
}
