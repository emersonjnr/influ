"use client";
// Escolha da forma de pagamento: dinheiro, permuta (produto/serviço da marca) ou os dois.
import { useState } from "react";
import { barterFee, brl, FEE_PERCENT } from "@/lib/constants";

export function PaymentFields({ defaultType = "DINHEIRO", defaultAmount = "", defaultBarter = "", defaultBarterValue = "", locked = false, products = [] }: {
  defaultType?: string; defaultAmount?: string; defaultBarter?: string; defaultBarterValue?: string;
  /** catálogo da marca: um clique preenche o que vai na permuta e o valor */
  products?: { id: string; name: string; price: number | null }[];
  /** influenciador: só ajusta o valor em dinheiro; a forma de pagamento é escolha da marca */
  locked?: boolean;
}) {
  const [type, setType] = useState(defaultType);
  const [bv, setBv] = useState(defaultBarterValue);
  const [bd, setBd] = useState(defaultBarter);
  const [picked, setPicked] = useState<string[]>([]);
  function pick(p: { id: string; name: string; price: number | null }) {
    const next = picked.includes(p.id) ? picked.filter((x) => x !== p.id) : [...picked, p.id];
    setPicked(next);
    const chosen = next.map((id) => products.find((x) => x.id === id)!).filter(Boolean); // na ordem em que foram clicados
    setBd(chosen.map((x) => x.name).join(" + "));
    const total = chosen.reduce((a, x) => a + (x.price ?? 0), 0);
    setBv(total ? String(Math.round(total / 100)) : "");
  }
  const bvCents = Math.round(Number(bv.replace(/\./g, "").replace(",", ".")) * 100) || 0;
  const opts: [string, string, string][] = [["DINHEIRO", "💵 Dinheiro", "Pago pela Influ, retido até a entrega"], ["PERMUTA", "🎁 Permuta", "Produto ou serviço da marca"], ["MISTO", "💵+🎁 Os dois", "Parte em dinheiro + permuta"]];
  if (locked) {
    return (
      <div className="flex flex-col gap-3">
        <input type="hidden" name="paymentType" value={defaultType} />
        {defaultType !== "DINHEIRO" && (
          <p className="rounded-2xl bg-violet-soft p-3 text-sm">🎁 A marca ofereceu permuta: <b>{defaultBarter}</b> (valor de mercado R$ {defaultBarterValue}). Só a marca muda a forma de pagamento.</p>
        )}
        {defaultType !== "PERMUTA" && (
          <label className="field"><span>{defaultType === "MISTO" ? "Valor em dinheiro (R$)" : "Valor (R$)"}</span><input name="amount" className="input" inputMode="decimal" defaultValue={defaultAmount} required /></label>
        )}
      </div>
    );
  }
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-semibold">Forma de pagamento</legend>
      <input type="hidden" name="paymentType" value={type} />
      <div role="radiogroup" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {opts.map(([v, l, d]) => (
          <button key={v} type="button" role="radio" aria-checked={type === v} onClick={() => setType(v)}
            className={`rounded-2xl border p-3 text-left text-sm transition ${type === v ? "border-brand bg-brand-soft ring-2 ring-brand" : "border-line bg-white hover:border-brand"}`}>
            <b className="block">{l}</b><span className="text-xs text-mute">{d}</span>
          </button>
        ))}
      </div>
      {type !== "PERMUTA" && (
        <label className="field"><span>Valor em dinheiro (R$)</span><input name="amount" className="input" inputMode="decimal" defaultValue={defaultAmount} required /></label>
      )}
      {type !== "DINHEIRO" && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-violet-soft p-3 sm:grid-cols-[1fr_11rem]">
          {products.length > 0 && (
            <div className="sm:col-span-2" data-testid="barter-catalog">
              <p className="mb-1 text-xs font-bold uppercase text-violet">Escolher do catálogo</p>
              <div className="flex flex-wrap gap-1.5">
                {products.map((p) => (
                  <button key={p.id} type="button" onClick={() => pick(p)} aria-pressed={picked.includes(p.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${picked.includes(p.id) ? "bg-violet text-white ring-violet" : "bg-white text-ink-soft ring-line hover:ring-violet"}`}>
                    {p.name}{p.price ? ` · ${brl(p.price)}` : ""}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="field"><span>O que a marca entrega</span>
            <input name="barterDescription" className="input" value={bd} onChange={(e) => setBd(e.target.value)} required placeholder="Ex.: jantar para 2 pessoas com sobremesa" /></label>
          <label className="field"><span>Valor de mercado (R$)</span>
            <input name="barterValue" className="input" inputMode="decimal" value={bv} onChange={(e) => setBv(e.target.value)} required placeholder="250" /></label>
          <p className="text-xs text-ink-soft sm:col-span-2">
            O valor declarado vai para o contrato. A marca paga à Influ {FEE_PERCENT}% dele em dinheiro ao fechar{bvCents > 0 ? <> (<b>{brl(barterFee(bvCents))}</b>)</> : ""}.
            A entrega é comprovada por um <b>código de permuta</b> validado pela marca, ou pela confirmação do influenciador.
          </p>
        </div>
      )}
    </fieldset>
  );
}
