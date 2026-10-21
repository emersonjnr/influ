"use client";
// Formulário da campanha distribuída: a conta da verba aparece na hora.
import { useState } from "react";
import { ActionForm, ChipGroup, SubmitButton } from "@/components/forms";
import { AiTextArea } from "@/components/ai-text";
import { ImageInput } from "@/components/image-input";
import { ProductPicker, type PickerProduct } from "@/components/product-picker";
import { createDistributedAction } from "@/app/actions";
import { NICHES, PLATFORMS, PLATFORM_LABEL, TIERS, TIER_INFO, brl, platformFee, tiersUpTo } from "@/lib/constants";
import type { Tier } from "@/db/schema";

export function DistributedForm({ balance, city, state, products, terms, brandTier }: { balance: number; city: string; state: string; products: PickerProduct[]; terms: string; brandTier: Tier }) {
  const allowed = tiersUpTo(brandTier);
  const [slots, setSlots] = useState("20");
  const [per, setPer] = useState("150");
  const n = Math.max(0, Math.round(Number(slots) || 0));
  const perCents = Math.round(Number(per.replace(/\./g, "").replace(",", ".")) * 100) || 0;
  const total = n * perCents;
  const fee = perCents ? platformFee(perCents) : 0;
  const short = total > balance;
  return (
    <ActionForm action={createDistributedAction} className="flex flex-col gap-5">
      <section className="panel flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="display text-lg font-bold">1. O que divulgar</h2>
        <label className="field"><span>Título</span><input name="title" className="input" required maxLength={100} placeholder="Ex.: Verão com o novo protetor FPS 50" /></label>
        <AiTextArea name="description" label="Descrição para os criadores" kind="campanha" summary={{ name: "summary", label: "Sobre (resumo curto)" }}
          placeholder="O produto, o público, o tom do conteúdo, o que não pode faltar…" />
        <label className="field"><span>Entregas de CADA criador</span><textarea name="deliverables" className="input min-h-28" required placeholder={"- 1 Reels de até 30 s usando o produto\n- 2 stories com o cupom VERAO10\n- Marcar @suamarca"} /></label>
        <div className="field"><span>Redes</span><ChipGroup name="platforms" options={PLATFORMS} labels={PLATFORM_LABEL} defaultValue={["INSTAGRAM"]} /></div>
        <div className="field"><span>Nichos (opcional)</span><ChipGroup name="niches" options={NICHES} /></div>
        <ProductPicker products={products} />
        <ImageInput name="image" label="Imagem da campanha (opcional)" shape="wide" />
      </section>

      <section className="panel flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="display text-lg font-bold">2. Quem pode entrar</h2>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Níveis de criador</legend>
          <p className="mb-2 text-xs text-mute" data-testid="tier-rule">Sua marca é nível <b>{TIER_INFO[brandTier].label}</b>: você chama criadores do seu nível para baixo. Níveis acima ficam para marcas maiores.</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TIERS.map((t) => (
              <label key={t} className={`flex items-start gap-2 rounded-xl border border-line p-2.5 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft ${allowed.includes(t) ? "" : "cursor-not-allowed opacity-50"}`}>
                <input type="checkbox" name="targetTiers" value={t} defaultChecked={allowed.includes(t)} disabled={!allowed.includes(t)} className="mt-0.5 accent-brand" />
                <span><b>{TIER_INFO[t].label}</b>{!allowed.includes(t) && " 🔒"}<span className="block text-xs text-mute">{TIER_INFO[t].influencer}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Região</legend>
          <div className="flex flex-wrap gap-2 text-sm">
            {[["BR", "Todo o Brasil"], ["UF", `Só ${state}`], ["CIDADE", `Só ${city}`]].map(([v, l]) => (
              <label key={v} className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
                <input type="radio" name="region" value={v} defaultChecked={v === "BR"} className="accent-brand" />{l}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Como os criadores entram</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="rounded-xl border border-line p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="radio" name="approval" value="AUTO" defaultChecked className="mr-2 accent-brand" /><b>Automático</b>
              <span className="block text-xs text-mute">Quem se encaixa nos critérios entra na hora, até acabarem as vagas. Mais rápido.</span>
            </label>
            <label className="rounded-xl border border-line p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="radio" name="approval" value="MANUAL" className="mr-2 accent-brand" /><b>Eu escolho</b>
              <span className="block text-xs text-mute">Os criadores se candidatam e você aprova vários de uma vez.</span>
            </label>
          </div>
        </fieldset>
      </section>

      <section className="panel flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="display text-lg font-bold">3. Verba</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="field"><span>Vagas (criadores)</span><input name="slots" className="input" inputMode="numeric" value={slots} onChange={(e) => setSlots(e.target.value.replace(/\D/g, ""))} required /></label>
          <label className="field"><span>Valor por criador (R$)</span><input name="amountPerSlot" className="input" inputMode="decimal" value={per} onChange={(e) => setPer(e.target.value)} required /></label>
          <label className="field"><span>Prazo para publicar (dias)</span><input name="deadlineDays" className="input" inputMode="numeric" defaultValue="10" required /></label>
        </div>
        <div className={`rounded-2xl p-4 ${short ? "bg-alert-soft" : "bg-jade-soft"}`} data-testid="dist-total">
          <p className="text-sm text-ink-soft">Verba total reservada agora</p>
          <p className="display text-3xl font-extrabold">{brl(total)}</p>
          <p className="text-xs text-ink-soft">{n} × {brl(perCents)} · cada criador recebe {brl(Math.max(0, perCents - fee))} (taxa Influ {brl(fee)} por vaga, só quando a entrega é aprovada) · vagas que não forem usadas voltam para a sua carteira ao encerrar.</p>
          <p className={`mt-1 text-sm font-semibold ${short ? "text-alert" : "text-jade"}`}>Seu saldo: {brl(balance)}{short ? " — adicione saldo na Carteira antes de publicar." : ""}</p>
        </div>
      </section>

      <section className="panel flex flex-col gap-3 p-5 sm:p-6">
        <h2 className="display text-lg font-bold">4. Termo de adesão</h2>
        <p className="text-sm text-mute">Você assina uma vez agora. Cada criador assina o mesmo termo ao entrar, e a vaga já começa paga.</p>
        <details className="rounded-xl bg-bg p-3 text-sm"><summary className="cursor-pointer font-semibold">Ler o termo (modelo)</summary>
          <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap font-sans text-xs text-ink-soft">{terms}</pre></details>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="aceite" className="mt-0.5 size-4 accent-brand" required />
          Li e assino o termo de adesão em nome da marca, e autorizo reservar a verba total da minha carteira.</label>
        <SubmitButton className="btn btn-money" pending="Publicando…">Assinar e publicar a campanha</SubmitButton>
      </section>
    </ActionForm>
  );
}
