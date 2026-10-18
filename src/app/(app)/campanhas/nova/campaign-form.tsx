"use client";
import { useActionState, useState, useEffect } from "react";
import { ActionForm, ChipGroup, FormMessage, SubmitButton } from "@/components/forms";
import { briefingAction, createCampaignAction } from "@/app/actions";
import { NICHES, PLATFORMS, PLATFORM_LABEL } from "@/lib/constants";
import { AiTextArea, ScheduleField } from "@/components/ai-text";
import { ProductPicker, type PickerProduct } from "@/components/product-picker";

type Brief = { title: string; description: string; deliverables: string; niches: string[]; platforms: string[] };

export function CampaignForm({ city, aiOn, canSchedule, minDate, slots, products }: { city: string; aiOn: boolean; canSchedule: boolean; minDate: string; slots: string; products: PickerProduct[] }) {
  const [state, genAction] = useActionState(briefingAction, undefined);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [version, setVersion] = useState(0); // força o formulário a recarregar os valores sugeridos
  useEffect(() => {
    if (state?.data) { setBrief(state.data as Brief); setVersion((v) => v + 1); }
  }, [state]);

  return (
    <div className="flex flex-col gap-5">
      <form action={genAction} className="rounded-[20px] bg-ink p-5 text-white">
        <label htmlFor="idea" className="display text-lg font-bold">Descreva a ideia em uma frase</label>
        <p className="text-sm text-white/70">{aiOn ? "A IA escreve o briefing completo para você revisar." : "Geramos um rascunho para você completar."}</p>
        <textarea id="idea" name="idea" rows={2} className="input mt-3 min-h-0 text-ink"
          placeholder="Ex.: quero divulgar nosso novo café colonial de domingo para famílias da cidade" />
        <div className="mt-3 flex items-center gap-3">
          <SubmitButton className="btn btn-money" pending="Escrevendo o briefing…">Gerar briefing</SubmitButton>
        </div>
        {state?.error && <FormMessage state={state} />}
        {state?.ok && <p className="mt-2 text-sm text-white/80" role="status">{state.ok}</p>}
      </form>

      <ActionForm action={createCampaignAction} className="panel flex flex-col gap-4 p-5 sm:p-7">
        <div key={version} className="flex flex-col gap-4">
          <label className="field"><span>Título</span><input className="input" name="title" defaultValue={brief?.title} required /></label>
          <AiTextArea name="description" label="Descrição (objetivo e público)" defaultValue={brief?.description} kind="campanha"
            summary={{ name: "summary", label: "Sobre (resumo curto)" }}
            placeholder="Escreva do seu jeito: o que é o produto, para quem, o que espera do criador…" />
          <ProductPicker products={products} />
          <label className="field"><span>Entregas</span><textarea className="input min-h-32" name="deliverables" defaultValue={brief?.deliverables} required placeholder={"- 1 Reels\n- 3 stories com link"} /></label>
          <div className="field"><span>Nichos</span><ChipGroup name="niches" options={NICHES} defaultValue={brief?.niches} /></div>
          <div className="field"><span>Redes</span><ChipGroup name="platforms" options={PLATFORMS} labels={PLATFORM_LABEL} defaultValue={brief?.platforms} /></div>
        </div>
        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
          <label className="field"><span>Orçamento total (R$)</span><input className="input" name="budget" inputMode="decimal" required placeholder="500" /></label>
          <label className="flex items-center gap-2 pb-2.5 text-sm">
            <input type="checkbox" name="local" className="size-4 accent-plum" /> Só para influenciadores de {city}
          </label>
        </div>
        <ScheduleField allowed={canSchedule} min={minDate} />
        <p className="text-xs text-mute">{slots}</p>
        <SubmitButton pending="Publicando…">Publicar campanha</SubmitButton>
      </ActionForm>
    </div>
  );
}
