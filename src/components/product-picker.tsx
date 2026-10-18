"use client";
// "Quais produtos entram nesta campanha?" — cartões para marcar (o passo some se a marca não tem catálogo).
import Link from "next/link";
import { useState } from "react";
import { brl } from "@/lib/constants";

export type PickerProduct = { id: string; name: string; price: number | null; imageUrl: string | null; description: string | null };

export function ProductPicker({ products, defaultValue = [] }: { products: PickerProduct[]; defaultValue?: string[] }) {
  const [sel, setSel] = useState<string[]>(defaultValue);
  if (!products.length) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-3 text-sm text-mute">
        🛍️ Tem produtos? Cadastre no <Link href="/perfil/produtos" className="font-semibold text-brand-deep underline">catálogo</Link> e escolha aqui nas próximas campanhas. É opcional.
      </p>
    );
  }
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <fieldset data-testid="product-picker">
      <legend className="mb-1 text-sm font-semibold">Quais produtos entram? <span className="font-normal text-mute">(opcional · {sel.length} escolhido{sel.length === 1 ? "" : "s"})</span></legend>
      {sel.map((id) => <input key={id} type="hidden" name="productIds" value={id} />)}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {products.map((p) => {
          const on = sel.includes(p.id);
          return (
            <li key={p.id}>
              <button type="button" onClick={() => toggle(p.id)} aria-pressed={on}
                className={`flex w-full items-center gap-2 rounded-2xl border p-2 text-left transition ${on ? "border-brand bg-brand-soft ring-2 ring-brand" : "border-line bg-white hover:border-brand"}`}>
                {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-11 shrink-0 rounded-xl object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-bg text-lg">🛍️</span>}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  {p.price != null && <span className="block text-xs text-jade">{brl(p.price)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
