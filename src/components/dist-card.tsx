// Cartão de campanha distribuída (lado do criador): quanto paga, quantas vagas restam, para quais níveis.
import Link from "next/link";
import { Avatar } from "@/components/ui";
import { brl } from "@/lib/constants";
import type { DistCard as D } from "@/lib/distributed";

export function DistCard({ c }: { c: D }) {
  return (
    <Link href={`/distribuidas/${c.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white hover:border-brand" data-testid="dist-card">
      <div className="relative h-24 bg-gradient-to-br from-brand to-violet">
        {c.imageUrl && <img src={c.imageUrl} alt="" className="absolute inset-0 size-full object-cover opacity-80" loading="lazy" />}
        <span className="absolute left-2 top-2 rounded-md bg-white px-1.5 py-0.5 text-[.65rem] font-extrabold uppercase text-brand-deep">📣 Vaga paga · {c.left} restante{c.left === 1 ? "" : "s"}</span>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <span className="flex items-center gap-2 text-xs text-mute"><Avatar name={c.company} src={c.brandAvatar} size={22} /><span className="truncate">{c.company}</span></span>
        <p className="mt-1 line-clamp-2 font-bold leading-snug group-hover:text-brand-deep">{c.title}</p>
        {c.summary && <p className="line-clamp-2 text-xs text-mute">{c.summary}</p>}
        <p className="mt-auto pt-2"><b className="display text-xl text-jade">{brl(c.amountPerSlot)}</b> <span className="text-xs text-mute">por criador · já depositado</span></p>
      </div>
    </Link>
  );
}
