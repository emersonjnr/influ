"use client";
// Formulário de contratação: escolhe a rede e os adicionais; o total atualiza na hora.
import { useState } from "react";
import { ActionForm, SubmitButton } from "./forms";
import { hireOfferAction } from "@/app/actions";
import { PlatformIcon } from "./cards";
import { brl, PLATFORM_LABEL } from "@/lib/constants";

export function HireForm({ offerId, price, platforms, defaultPlatform, addons, canHire, reason }: {
  offerId: string; price: number; platforms: string[]; defaultPlatform: string; addons: { name: string; price: number }[]; canHire: boolean; reason?: string;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const [platform, setPlatform] = useState(defaultPlatform);
  const total = price + picked.reduce((s, i) => s + addons[i].price, 0);
  return (
    <ActionForm action={hireOfferAction} hidden={{ offerId }} className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-2 font-bold">Escolha a plataforma</legend>
        <div className="flex flex-wrap gap-2">
          {platforms.map((p) => (
            <label key={p} className={`flex w-24 cursor-pointer flex-col items-center gap-1 rounded-2xl border-[1.5px] p-3 text-xs font-semibold ${platform === p ? "border-brand bg-brand-soft text-brand-deep shadow" : "border-line text-mute"}`}>
              <input type="radio" name="platform" value={p} checked={platform === p} onChange={() => setPlatform(p)} className="sr-only" />
              <PlatformIcon p={p} size={30} />{PLATFORM_LABEL[p]}
            </label>
          ))}
        </div>
      </fieldset>

      {addons.length > 0 && (
        <fieldset>
          <legend className="mb-2 font-bold">Adicionais</legend>
          <ul className="flex flex-col gap-2">
            {addons.map((a, i) => (
              <li key={i}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                  <input type="checkbox" name="addon" value={i} className="size-4 accent-brand"
                    onChange={(e) => setPicked((x) => (e.target.checked ? [...x, i] : x.filter((y) => y !== i)))} />
                  <span className="flex-1 text-sm font-semibold">{a.name}</span>
                  <span className="text-sm font-bold text-jade">+ {brl(a.price)}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <label className="field"><span>Mensagem para o influenciador (opcional)</span>
        <textarea name="message" className="input min-h-20" placeholder="Conte sobre a marca, o produto e o que espera da divulgação." />
      </label>

      <div className="sticky bottom-20 flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3 shadow-lg lg:static lg:shadow-none">
        <div>
          <p className="text-xs text-mute">Total {picked.length ? `com ${picked.length} adicional${picked.length > 1 ? "is" : ""}` : ""}</p>
          <p className="display text-2xl font-extrabold text-jade">{brl(total)}</p>
        </div>
        {canHire
          ? <SubmitButton className="btn btn-hot h-12 px-6" pending="Abrindo negociação…">Contratar</SubmitButton>
          : <p className="max-w-[16rem] text-right text-xs text-mute">{reason}</p>}
      </div>
    </ActionForm>
  );
}
