// Mostra, num exemplo de R$ 1.000, quanto fica com cada um: Influ, agência e influenciador.
import { brl, FEE_PERCENT } from "@/lib/constants";

export function SplitPreview({ pct, base = 100_000 }: { pct: number; base?: number }) {
  const influ = Math.round((base * FEE_PERCENT) / 100);
  const agency = Math.round((base * pct) / 100);
  const creator = base - influ - agency;
  const parts = [
    { label: "Influenciador", v: creator, color: "#00a3ad" },
    { label: "Agência", v: agency, color: "#7c3aed" },
    { label: "Influ", v: influ, color: "#f26a13" },
  ];
  return (
    <div className="rounded-2xl bg-bg p-3">
      <p className="text-xs font-semibold text-mute">Numa parceria de {brl(base)}:</p>
      <div className="mt-2 flex h-3 gap-[2px] overflow-hidden rounded-full" aria-hidden>
        {parts.filter((p) => p.v > 0).map((p) => <span key={p.label} style={{ width: `${(p.v / base) * 100}%`, background: p.color }} />)}
      </div>
      <ul className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
        {parts.map((p) => (
          <li key={p.label}>
            <span className="mx-auto mb-0.5 block size-2 rounded-full" style={{ background: p.color }} />
            <b className="block text-sm">{brl(p.v)}</b>
            <span className="text-mute">{p.label} · {Math.round((p.v / base) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
