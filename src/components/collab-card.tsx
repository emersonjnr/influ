// Cartão de collab em grupo para a vitrine (rail).
import Link from "next/link";
import type { CollabItem } from "@/lib/collabs";
import { brl, PLATFORM_LABEL } from "@/lib/constants";
import { Avatar } from "./ui";

export function CollabCard({ c }: { c: CollabItem }) {
  return (
    <Link href={`/collabs/${c.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(16,39,43,.05)] hover:border-pink">
      <div className="relative h-28 bg-gradient-to-br from-pink via-violet to-brand p-3 text-white">
        <span className="badge bg-white/25 text-white">🎉 Evento em grupo · {c.slots} criadores</span>
        <p className="absolute bottom-2 left-3 right-3 line-clamp-2 font-extrabold leading-tight">{c.title}</p>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3 text-sm">
        <span className="flex items-center gap-2"><Avatar name={c.company} src={c.avatar} size={22} /><b className="truncate">{c.company}</b></span>
        <span className="text-xs text-mute">{PLATFORM_LABEL[c.platform] ?? c.platform}{c.city ? ` · ${c.city}` : ""}{c.eventDate ? ` · ${c.eventDate.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}</span>
        <span className="mt-auto flex items-center justify-between pt-1"><b className="text-hot">{brl(c.amountPerSlot)}<span className="text-xs font-normal text-mute"> /vaga</span></b>
          <span className="badge bg-pink-soft text-pink">{c.left} vaga{c.left > 1 ? "s" : ""}</span></span>
      </div>
    </Link>
  );
}
