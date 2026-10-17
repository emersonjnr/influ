// Gráficos simples feitos com HTML/CSS (sem biblioteca): leves, nítidos e responsivos.
// Regras seguidas: barras finas com ponta arredondada, 2px de respiro entre segmentos,
// grade discreta, legenda sempre presente com 2+ séries, dica ao passar o mouse
// e uma tabela com os números (para quem não enxerga bem as cores).
import type { ReactNode } from "react";

export type Series = { key: string; name: string; color: string };
type Row = { label: string } & Record<string, number | string>;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</li>
      ))}
    </ul>
  );
}

export function DataTable({ rows, series, fmt }: { rows: Row[]; series: Series[]; fmt: (n: number) => string }) {
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer font-semibold text-mute hover:text-ink">Ver em tabela</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className="text-mute"><th className="py-1 pr-3 font-semibold">Mês</th>{series.map((s) => <th key={s.key} className="py-1 pr-3 text-right font-semibold">{s.name}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.label} className="border-t border-line"><td className="py-1 pr-3">{r.label}</td>{series.map((s) => <td key={s.key} className="py-1 pr-3 text-right tabular-nums">{fmt(Number(r[s.key]))}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Colunas por mês. stacked=true empilha as séries (ex.: receita por fonte);
 * stacked=false coloca lado a lado (ex.: influenciadores × marcas).
 */
export function ColumnChart({ rows, series, fmt, stacked = true, height = 190, highlightLast }: {
  rows: Row[]; series: Series[]; fmt: (n: number) => string; stacked?: boolean; height?: number; highlightLast?: ReactNode;
}) {
  const totals = rows.map((r) => series.reduce((a, s) => a + Number(r[s.key]), 0));
  const max = niceMax(stacked ? Math.max(...totals) : Math.max(...rows.flatMap((r) => series.map((s) => Number(r[s.key])))));
  return (
    <div>
      <div className="relative flex gap-1 pl-12 sm:gap-2" style={{ height }}>
        {/* grade discreta: 0, metade e topo */}
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="pointer-events-none absolute inset-x-0 pl-12" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute left-0 -translate-y-1/2 text-[.68rem] tabular-nums text-mute">{fmt(max * f)}</span>
            <div className={`border-t ${f === 0 ? "border-ink/25" : "border-dashed border-line"}`} />
          </div>
        ))}
        {rows.map((r, i) => (
          <div key={r.label} className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]" tabIndex={0}>
            {stacked ? (
              <div className="flex w-full max-w-[44px] flex-col-reverse gap-[2px]" style={{ height: `${(totals[i] / max) * 100}%` }}>
                {series.map((s, k) => {
                  const v = Number(r[s.key]);
                  if (!v) return null;
                  const top = series.slice(k + 1).every((n) => !Number(r[n.key]));
                  return <div key={s.key} style={{ height: `${(v / totals[i]) * 100}%`, background: s.color, minHeight: 2 }} className={top ? "rounded-t-[4px]" : ""} />;
                })}
              </div>
            ) : series.map((s) => (
              <div key={s.key} className="w-full max-w-[20px] rounded-t-[4px]" style={{ height: `${(Number(r[s.key]) / max) * 100}%`, background: s.color, minHeight: 2 }} />
            ))}
            {/* dica ao passar o mouse (ou focar com o teclado) */}
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max -translate-x-1/2 rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus:block">
              <p className="font-bold">{r.label}</p>
              {series.map((s) => <p key={s.key} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: s.color }} />{s.name}: <b>{fmt(Number(r[s.key]))}</b></p>)}
              {stacked && series.length > 1 && <p className="mt-1 border-t border-white/20 pt-1">Total: <b>{fmt(totals[i])}</b></p>}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 pl-12 sm:gap-2">
        {rows.map((r, i) => (
          <span key={r.label} className={`min-w-0 flex-1 text-center text-[.6rem] sm:text-[.7rem] ${i === rows.length - 1 ? "font-bold text-ink" : "text-mute"}`}>{r.label}</span>
        ))}
      </div>
      {highlightLast ?? (rows.at(-1)?.label.endsWith("*") && <p className="mt-1 text-right text-[.68rem] text-mute">* mês em andamento</p>)}
    </div>
  );
}

/** Barras horizontais (ranking, funil) — rótulo à esquerda, valor à direita */
export function HBars({ rows, color, fmt, capitalize }: { rows: { label: string; value: number; note?: string }[]; color: string; fmt: (n: number) => string; capitalize?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${fmt(r.value)}${r.note ? ` · ${r.note}` : ""}`}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className={`truncate font-semibold ${capitalize ? "capitalize" : ""}`}>{r.label}</span>
            <span className="shrink-0 tabular-nums"><b>{fmt(r.value)}</b>{r.note && <span className="ml-1 text-xs text-mute">{r.note}</span>}</span>
          </div>
          <div className="h-2.5 rounded-full bg-bg">
            <div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
