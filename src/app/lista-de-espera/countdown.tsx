"use client";
// Contagem regressiva até o lançamento (atualiza a cada segundo)
import { useEffect, useState } from "react";

export function Countdown({ to, light = false }: { to: string; light?: boolean }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now === null) return <div className="h-[4.5rem]" aria-hidden />;
  const left = Math.max(0, target - now);
  if (!left) return <p className="display text-xl font-extrabold">A Influ está no ar! 🎉</p>;
  const parts: [number, string][] = [[Math.floor(left / 86400000), "dias"], [Math.floor(left / 3600000) % 24, "horas"], [Math.floor(left / 60000) % 60, "min"], [Math.floor(left / 1000) % 60, "seg"]];
  return (
    <div className="flex gap-2" data-testid="countdown" aria-label={`Faltam ${parts[0][0]} dias para o lançamento`}>
      {parts.map(([v, l]) => (
        <div key={l} className={`min-w-[3.6rem] rounded-2xl px-2 py-2 text-center ${light ? "bg-white/20 ring-1 ring-white/40" : "bg-bg ring-1 ring-line"}`}>
          <p className="display text-2xl font-extrabold tabular-nums">{String(v).padStart(2, "0")}</p>
          <p className="text-[.7rem] font-semibold uppercase tracking-wide opacity-80">{l}</p>
        </div>
      ))}
    </div>
  );
}

export function CopyLink({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input readOnly value={url} className="input min-w-0 flex-1 text-sm" data-testid="ref-link" onFocus={(e) => e.target.select()} />
      <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(url).then(() => setOk(true), () => setOk(false)); setTimeout(() => setOk(false), 2500); }}>
        {ok ? "Copiado ✓" : "Copiar link"}
      </button>
      <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(`Entrei na lista de espera da Influ, o marketplace que conecta criadores e marcas com contrato e pagamento garantido. Entra também: ${url}`)}`}>
        Mandar no WhatsApp
      </a>
    </div>
  );
}
