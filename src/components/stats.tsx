// Estatísticas do perfil (Figma): seguidores por rede (barras) e faixa etária (rosca).
import { audience, AGE_BANDS, compact, PLATFORM_LABEL } from "@/lib/constants";
import { PlatformIcon } from "./cards";

const AGE_COLORS = ["#00b2bd", "#f2295b", "#ffb800", "#7c3aed", "#ff6a13", "#13a35a"];

export function NetworkBars({ networks }: { networks: { platform: string; followers: number }[] }) {
  const max = Math.max(1, ...networks.map((n) => n.followers));
  return (
    <ul className="flex flex-col gap-3">
      {networks.map((n) => (
        <li key={n.platform} className="grid grid-cols-[1.75rem_1fr_4.5rem] items-center gap-3">
          <PlatformIcon p={n.platform} size={24} />
          <span className="h-3 overflow-hidden rounded-full bg-bg">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(4, (n.followers / max) * 100)}%` }} />
          </span>
          <span className="text-right text-sm font-bold" title={`${PLATFORM_LABEL[n.platform]}: ${audience(n.platform, n.followers)}`}>{compact(n.followers)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Rosca de faixa etária com legenda (valores em %) */
export function AgeDonut({ ages }: { ages: Record<string, number> }) {
  const order = (k: string) => { const i = AGE_BANDS.indexOf(k); return i < 0 ? 99 : i; };
  const entries = Object.entries(ages).filter(([, v]) => v > 0).sort((a, b) => order(a[0]) - order(b[0]));
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) return <p className="text-sm text-mute">O influenciador ainda não informou a faixa etária do público.</p>;
  const R = 15.9155; // circunferência = 100
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 42 42" className="size-40 -rotate-90" role="img" aria-label="Faixa etária do público">
        <circle cx="21" cy="21" r={R} fill="none" stroke="var(--color-bg)" strokeWidth="7" />
        {entries.map(([k, v], i) => {
          const pct = (v / total) * 100;
          const el = <circle key={k} cx="21" cy="21" r={R} fill="none" stroke={AGE_COLORS[i % AGE_COLORS.length]} strokeWidth="7"
            strokeDasharray={`${pct} ${100 - pct}`} strokeDashoffset={-acc} />;
          acc += pct;
          return el;
        })}
      </svg>
      <ul className="flex flex-col gap-1.5 text-sm">
        {entries.map(([k, v], i) => (
          <li key={k} className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: AGE_COLORS[i % AGE_COLORS.length] }} />
            <span className="w-20">{k} anos</span><b>{Math.round((v / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
