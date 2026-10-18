"use client";
// Coração de favoritar (marca ↔ influenciador). Atualiza na hora e confirma no servidor.
import { useState, useTransition } from "react";
import { toggleFavoriteAction } from "@/app/actions";

export function FavoriteButton({ targetUserId, initial, label = false }: { targetUserId: string; initial: boolean; label?: boolean }) {
  const [fav, setFav] = useState(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <button type="button" aria-pressed={fav} disabled={pending}
      title={fav ? "Remover dos favoritos" : "Favoritar"}
      onClick={() => start(async () => {
        setFav(!fav); setMsg(null);
        const r = await toggleFavoriteAction(targetUserId);
        setFav(r.fav); if (r.error) setMsg(r.error);
      })}
      className={`relative inline-flex items-center gap-1.5 rounded-full ${label ? "btn btn-ghost btn-sm" : "size-9 justify-center hover:bg-plum-soft"} ${fav ? "text-danger" : "text-mute"}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
      </svg>
      {label ? (fav ? "Favorito" : "Favoritar") : <span className="sr-only">{fav ? "Remover dos favoritos" : "Favoritar"}</span>}
      {msg && <span role="alert" className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl bg-ink p-2 text-left text-xs font-medium text-white shadow-lg">{msg} <a href="/planos" className="underline">Ver o Pro</a></span>}
    </button>
  );
}
