// Peças visuais reaproveitadas em todo o app (sem estado, rodam no servidor).
import Link from "next/link";
import type { Tier, DealStatus } from "@/db/schema";
import { TIER_INFO, STATUS_INFO, PLATFORM_LABEL } from "@/lib/constants";

const AVATAR_BG = ["#5b2a9a", "#0f8f6f", "#a8602f", "#127e96", "#b42335", "#6d7890", "#a97c06"];
export function Avatar({ name, size = 44, src }: { name: string; size?: number; src?: string | null }) {
  if (src) return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  const bg = AVATAR_BG[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_BG.length];
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full font-bold text-white"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.38, fontFamily: "var(--font-display)" }}>
      {initials}
    </span>
  );
}

const MEDAL_GLYPH: Record<Tier, string> = { BRONZE: "B", PRATA: "P", OURO: "O", DIAMANTE: "◆" };
export function Medal({ tier }: { tier: Tier }) {
  return (
    <span className={`medal medal-${tier}`} title={`Nível ${TIER_INFO[tier].label}`}>
      <i>{MEDAL_GLYPH[tier]}</i>{TIER_INFO[tier].label}
    </span>
  );
}

export function Stars({ rating, count }: { rating: number; count?: number }) {
  if (!count) return <span className="text-sm text-mute">Novo na Influ</span>;
  return (
    <span className="text-sm text-ink-soft" aria-label={`Nota ${rating.toFixed(1)} de 5`}>
      <span className="text-ouro">★</span> <b>{rating.toFixed(1)}</b>
      <span className="text-mute"> ({count})</span>
    </span>
  );
}

const TONE: Record<string, string> = {
  neutral: "bg-plum-soft text-plum",
  warn: "bg-alert-soft text-alert",
  info: "bg-diamante-soft text-diamante",
  ok: "bg-jade-soft text-jade",
  bad: "bg-danger-soft text-danger",
};
export function StatusPill({ status }: { status: DealStatus }) {
  const s = STATUS_INFO[status];
  return <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE[s.tone]}`}>{s.label}</span>;
}

export function Platforms({ list }: { list: string[] }) {
  return <span className="text-sm text-mute">{list.map((p) => PLATFORM_LABEL[p] ?? p).join(", ")}</span>;
}

export function PageTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[1.9rem] font-bold sm:text-[2.3rem]">{title}</h1>
        {sub && <p className="mt-1 max-w-[62ch] text-mute">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) {
  return (
    <div className="panel px-6 py-10 text-center">
      <p className="display text-xl font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-[46ch] text-mute">{text}</p>
      {href && cta && <Link href={href} className="btn mt-5">{cta}</Link>}
    </div>
  );
}

export function MatchRing({ score }: { score: number }) {
  const color = score >= 75 ? "var(--color-jade)" : score >= 50 ? "var(--color-ouro)" : "var(--color-mute)";
  return (
    <span className="relative grid grid-cols-1 size-12 shrink-0 place-items-center" title={`${score}% compatível`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--color-line)" strokeWidth="3" />
        <circle cx="18" cy="18" r="15.5" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"
          strokeDasharray={`${(score / 100) * 97.4} 97.4`} />
      </svg>
      <span className="text-[.8rem] font-bold">{score}<span className="text-[.6rem]">%</span></span>
      <span className="sr-only">de compatibilidade</span>
    </span>
  );
}

/** Selo de conteúdo patrocinado (transparência exigida pelo CDC/CONAR) */
export function BoostTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[.7rem] font-bold text-white" title="Perfil pago para aparecer no topo">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
      Destaque
    </span>
  );
}
