"use client";
// Peças visuais dos planos e da comunidade: selo Pro, botão de hype e faixa "Em alta".
import Link from "next/link";
import { useState, useTransition } from "react";
import { toggleHypeAction } from "@/app/actions";
import type { HypeStatus } from "@/lib/hype";

export function ProBadge({ brand, light }: { brand?: boolean; light?: boolean }) {
  return (
    <span title={brand ? "Assinante Marca Pro" : "Assinante Criador Pro"}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold ${light ? "bg-white/15 text-white ring-1 ring-white/30" : "bg-violet/10 text-violet"}`}>
      ⭐ PRO
    </span>
  );
}

/** Botão "🔥 Hypar". Mostra quantos hypes o perfil tem e quantos você ainda pode dar na semana. */
export function HypeButton({ targetId, initial }: { targetId: string; initial: HypeStatus }) {
  const [s, setS] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!s.can) return s.count ? <span className="px-2 text-sm font-bold text-pink" title="Hypes da comunidade nos últimos 7 dias">🔥 {s.count}</span> : null;
  return (
    <span className="relative">
      <button type="button" disabled={pending} aria-pressed={s.mine} data-testid="hype-btn"
        title={s.mine ? "Retirar meu hype" : `Hypar este perfil (você tem ${s.left} de 3 nesta semana)`}
        onClick={() => start(async () => {
          setErr(null);
          const r = await toggleHypeAction(targetId);
          if (r.status) setS(r.status);
          if (r.error) setErr(r.error);
        })}
        className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-bold transition ${s.mine ? "bg-pink text-white" : "hover:bg-pink-soft text-pink"}`}>
        🔥 {s.mine ? "Hypado" : "Hypar"}{s.count > 0 && <span className={s.mine ? "text-white/85" : "text-mute"}>{s.count}</span>}
      </button>
      {err && <span role="alert" className="absolute right-0 top-full z-20 mt-1 w-60 rounded-xl bg-ink p-2 text-xs font-medium text-white shadow-lg">{err}</span>}
    </span>
  );
}

type Trend = { userId: string; name: string; avatarUrl: string | null; sub: string; href: string; hypes: number };
/** Faixa "Em alta pela comunidade" (separada do destaque pago) */
export function TrendingRail({ items, title = "🔥 Em alta pela comunidade" }: { items: Trend[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section aria-label="Em alta pela comunidade" data-testid="trending">
      <div className="mb-2 flex items-end justify-between gap-2">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <span className="text-xs text-mute">Hypes dos últimos 7 dias · não é pago</span>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((t, i) => (
          <li key={t.userId} className="w-36 shrink-0 snap-start">
            <Link href={t.href} className="flex flex-col items-center rounded-2xl bg-white p-3 text-center ring-1 ring-line hover:ring-pink">
              <span className="relative">
                {t.avatarUrl ? <img src={t.avatarUrl} alt="" className="size-16 rounded-full object-cover" /> : <span className="grid size-16 place-items-center rounded-full bg-pink-soft text-xl font-bold text-pink">{t.name[0]}</span>}
                <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-pink text-xs font-extrabold text-white">{i + 1}</span>
              </span>
              <span className="mt-2 w-full truncate text-sm font-bold">{t.name}</span>
              <span className="w-full truncate text-xs capitalize text-mute">{t.sub}</span>
              <span className="mt-1 text-xs font-bold text-pink">🔥 {t.hypes} hypes</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
